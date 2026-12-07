import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import Login from "./Login";

describe("Login", () => {
  it("shows a validation error when fields are empty", async () => {
    const user = userEvent.setup();

    render(<Login onLogin={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Sign In" }));

    expect(screen.getByRole("alert").textContent).toBe(
      "Email and password are required."
    );
  });

  it("shows an error when login fails", async () => {
    const user = userEvent.setup();

    const onLogin = vi
      .fn()
      .mockRejectedValue(new Error("Invalid credentials."));

    render(<Login onLogin={onLogin} />);

    await user.type(
      screen.getByLabelText("Email"),
      "learner@example.com"
    );

    await user.type(
      screen.getByLabelText("Password"),
      "wrong-password"
    );

    await user.click(screen.getByRole("button", { name: "Sign In" }));

    expect(await screen.findByRole("alert")).not.toBeNull();
    expect(screen.getByRole("alert").textContent).toBe(
      "Invalid credentials."
    );

    expect(onLogin).toHaveBeenCalledWith({
      email: "learner@example.com",
      password: "wrong-password",
    });
  });

  it("disables the submit button while login is pending", async () => {
    const user = userEvent.setup();

    let resolveLogin;

    const onLogin = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveLogin = resolve;
        })
    );

    render(<Login onLogin={onLogin} />);

    await user.type(
      screen.getByLabelText("Email"),
      "learner@example.com"
    );

    await user.type(
      screen.getByLabelText("Password"),
      "correct-password"
    );

    await user.click(screen.getByRole("button", { name: "Sign In" }));

    const loadingButton = await screen.findByRole("button", {
      name: "Signing in...",
    });

    expect(loadingButton.disabled).toBe(true);

    resolveLogin();

    await waitFor(() => {
      const submitButton = screen.getByRole("button", {
        name: "Sign In",
      });

      expect(submitButton.disabled).toBe(false);
    });
  });
});