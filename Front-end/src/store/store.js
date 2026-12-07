import { configureStore } from "@reduxjs/toolkit";  
import authReducer from "../features/auth/authSlice";
import uiReducer from "../features/auth/ui/uiSlice";

export const store = configureStore({
    reducer: {
        auth: authReducer,
        ui: uiReducer,
    },
});