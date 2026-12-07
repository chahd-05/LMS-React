import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse, delay } from "msw";

import PublicCourse from "./PublicCourse";
import { server } from "../test/server";

const catalogUrl = "http://localhost:3000/api/courses";

const createQueryClient = () =>
  new QueryClient({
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

function renderPublicCourse() {
  const queryClient = createQueryClient();

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <PublicCourse />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const courses = [
  {
    id: "course-1",
    title: "React Fundamentals",
    description: "Learn React from zero.",
    category: "Frontend",
    level: "Beginner",
    createdAt: "2026-12-01T10:00:00.000Z",
  },
  {
    id: "course-2",
    title: "Node API",
    description: "Build REST APIs with Node.js.",
    category: "Backend",
    level: "Intermediate",
    createdAt: "2026-12-02T10:00:00.000Z",
  },
];

describe("PublicCourse", () => {
  it("shows a loading state while courses are being fetched", async () => {
    server.use(
      http.get(catalogUrl, async () => {
        await delay(150);

        return HttpResponse.json({
          data: courses,
        });
      })
    );

    renderPublicCourse();

    expect(screen.getByRole("status").textContent).toBe(
      "Loading courses..."
    );

    expect(await screen.findByText("React Fundamentals")).not.toBeNull();
  });

  it("shows an error and allows retry when the API fails", async () => {
    const user = userEvent.setup();

    let requestCount = 0;

    server.use(
      http.get(catalogUrl, () => {
        requestCount += 1;

        if (requestCount === 1) {
          return HttpResponse.json(
            { message: "Catalog unavailable" },
            { status: 503 }
          );
        }

        return HttpResponse.json({
          data: courses,
        });
      })
    );

    renderPublicCourse();

    expect(await screen.findByRole("alert")).not.toBeNull();
    expect(screen.getByRole("alert").textContent).toBe(
      "Catalog unavailable"
    );

    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("React Fundamentals")).not.toBeNull();
    expect(requestCount).toBe(2);
  });

  it("shows an empty state when the catalog has no courses", async () => {
    server.use(
      http.get(catalogUrl, () =>
        HttpResponse.json({
          data: [],
        })
      )
    );

    renderPublicCourse();

    expect(
      await screen.findByText("No courses available")
    ).not.toBeNull();

    expect(
      screen.getByText(
        "There are no published courses in the catalog yet."
      )
    ).not.toBeNull();
  });

  it("filters courses using the search field", async () => {
    const user = userEvent.setup();

    server.use(
      http.get(catalogUrl, () =>
        HttpResponse.json({
          data: courses,
        })
      )
    );

    renderPublicCourse();

    expect(await screen.findByText("React Fundamentals")).not.toBeNull();
    expect(screen.getByText("Node API")).not.toBeNull();

    const searchInput = screen.getByLabelText("Search courses");

    await user.type(searchInput, "Angular");

    expect(screen.getByText("No matching courses")).not.toBeNull();
    expect(screen.queryByText("React Fundamentals")).toBeNull();
    expect(screen.queryByText("Node API")).toBeNull();
  });

  it("filters courses by category and resets filters", async () => {
    const user = userEvent.setup();

    server.use(
      http.get(catalogUrl, () =>
        HttpResponse.json({
          data: courses,
        })
      )
    );

    renderPublicCourse();

    expect(await screen.findByText("React Fundamentals")).not.toBeNull();

    await user.selectOptions(
      screen.getByLabelText("Category"),
      "Backend"
    );

    expect(screen.getByText("Node API")).not.toBeNull();
    expect(screen.queryByText("React Fundamentals")).toBeNull();

    const clearButton = screen.getByRole("button", {
      name: "Clear filters",
    });

    expect(clearButton.disabled).toBe(false);

    await user.click(clearButton);

    expect(screen.getByText("React Fundamentals")).not.toBeNull();
    expect(screen.getByText("Node API")).not.toBeNull();
  });
});