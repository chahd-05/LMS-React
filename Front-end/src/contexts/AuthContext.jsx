import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useNavigate } from "react-router";
import { getCurrentUserApi, loginApi } from "../services/auth/api";
import AuthContext from "./AuthContextValue";

const allowedRoles = ["learner", "trainer", "admin"];

const isUserProfile = (user) =>
  user &&
  typeof user.id === "string" &&
  typeof user.name === "string" &&
  allowedRoles.includes(user.role);

function AuthProvider({ children }) {
  const navigate = useNavigate();
  const [auth, setAuth] = useState(() => {
    const token = localStorage.getItem("token");

    return {
      token,
      user: null,
      loading: Boolean(token),
      error: "",
    };
  });
  const [restoreAttempt, setRestoreAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const token = localStorage.getItem("token");

    if (!token) {
      return () => {
        active = false;
        controller.abort();
      };
    }

    const restoreSession = async () => {
      try {
        const response = await getCurrentUserApi({
          signal: controller.signal,
        });
        const user = response.data;

        if (!isUserProfile(user)) {
          throw new Error("The session profile response was invalid.");
        }

        if (active && localStorage.getItem("token") === token) {
          setAuth({ token, user, loading: false, error: "" });
        }
      } catch (requestError) {
        if (
          !active ||
          controller.signal.aborted ||
          requestError.code === "ERR_CANCELED"
        ) {
          return;
        }

        if (localStorage.getItem("token") !== token) {
          return;
        }

        const status = requestError.response?.status;
        if (status === 401 || status === 404) {
          localStorage.removeItem("token");
          setAuth({ token: null, user: null, loading: false, error: "" });
          return;
        }

        setAuth({
          token,
          user: null,
          loading: false,
          error:
            requestError.response?.data?.message ||
            "Unable to verify your session. Check your connection and retry.",
        });
      }
    };

    void restoreSession();

    return () => {
      active = false;
      controller.abort();
    };
  }, [restoreAttempt]);

  const login = useCallback(async (credentials) => {
    const response = await loginApi(credentials);
    const { token, user } = response.data || {};

    if (typeof token !== "string" || !token || !isUserProfile(user)) {
      throw new Error("The login response was invalid.");
    }

    localStorage.setItem("token", token);
    setAuth({ token, user, loading: false, error: "" });

    return user;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("token");
    setAuth({ token: null, user: null, loading: false, error: "" });
    setRestoreAttempt((attempt) => attempt + 1);
    navigate("/login", { replace: true });
  }, [navigate]);

  const retryRestore = useCallback(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      setAuth({ token: null, user: null, loading: false, error: "" });
      return;
    }

    setAuth({ token, user: null, loading: true, error: "" });
    setRestoreAttempt((attempt) => attempt + 1);
  }, []);

  const value = useMemo(
    () => ({
      user: auth.user,
      token: auth.token,
      isAuthenticated: Boolean(auth.token && auth.user),
      loading: auth.loading,
      error: auth.error,
      login,
      logout,
      retryRestore,
    }),
    [auth, login, logout, retryRestore],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export { AuthProvider };
