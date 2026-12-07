import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import LearningPlayer from "./LearningPlayer";

import {
  getCourseByIdApi,
} from "../../services/courses/api";

import {
  getCourseModulesApi,
  getCourseResumeApi,
  getModuleResourcesApi,
  getModuleResourceProgressApi,
  getCourseProgressApi,
} from "../../services/learning/api";

vi.mock("../../services/courses/api", () => ({
  getCourseByIdApi: vi.fn(),
}));

vi.mock("../../services/learning/api", () => ({
  getCourseModulesApi: vi.fn(),
  getCourseResumeApi: vi.fn(),
  getModuleResourcesApi: vi.fn(),
  getModuleResourceProgressApi: vi.fn(),
  getCourseProgressApi: vi.fn(),
  getResourceFileApi: vi.fn(),
  consultResourceApi: vi.fn(),
  completeModuleApi: vi.fn(),
}));

const courseId = "aaaaaaaaaaaaaaaaaaaaaaaa";
const firstModuleId = "111111111111111111111111";
const secondModuleId = "222222222222222222222222";

const progress = {
  percentage: 0,
  completedModules: 0,
  totalModules: 2,
  consultedResources: 0,
  totalResources: 2,
};

function renderLearningPlayer() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
      mutations: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter
        initialEntries={[
          `/learn/${courseId}/modules/${secondModuleId}`,
        ]}
      >
        <Routes>
          <Route
            path="/learn/:courseId/modules/:moduleId"
            element={<LearningPlayer />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("LearningPlayer locked modules", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    getCourseByIdApi.mockResolvedValue({
      data: {
        data: {
          id: courseId,
          title: "React Fundamentals",
        },
      },
    });

    getCourseModulesApi.mockResolvedValue({
      data: {
        data: [
          {
            id: firstModuleId,
            title: "Introduction",
          },
          {
            id: secondModuleId,
            title: "Advanced React",
          },
        ],
      },
    });

    getCourseResumeApi.mockResolvedValue({
      data: {
        data: {
          courseId,
          courseCompleted: false,
          currentModule: {
            id: firstModuleId,
          },
          progress,
        },
      },
    });

    getCourseProgressApi.mockResolvedValue({
      data: { data: progress },
    });
  });

  it("shows a locked module and prevents access to it", async () => {
    renderLearningPlayer();

    expect(
      await screen.findByRole("heading", { name: "Module locked" })
    ).not.toBeNull();

    const lockedModuleButton = screen.getByRole("button", {
      name: /Advanced React/,
    });

    expect(lockedModuleButton.disabled).toBe(true);

    expect(
      screen.getByText(
        "The backend has not advanced the course to this module yet. Complete the current module first."
      )
    ).not.toBeNull();

    // Resources of a locked module must not be requested.
    expect(getModuleResourcesApi).not.toHaveBeenCalled();
    expect(getModuleResourceProgressApi).not.toHaveBeenCalled();
  });
});