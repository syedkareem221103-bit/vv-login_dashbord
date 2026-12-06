import { Router } from "express";
import {
  changePassword,
  deleteAccount,
  getCurrentUser,
  logout,
  updateProfile,
} from "../controllers/accountController";
import { adminSignup, login, signup } from "../controllers/authController";
import {
  getActivity,
  getNotifications,
  markNotificationRead,
} from "../controllers/dashboardController";
import {
  requireAuth,
  requireRequestHeader,
  requireSessionCsrf,
} from "../middleware/auth";

const router = Router();

router.post("/signup", requireRequestHeader, signup);
router.post("/admin/signup", requireRequestHeader, adminSignup);
router.post("/login", requireRequestHeader, login);

router.get("/me", requireAuth, getCurrentUser);
router.post("/logout", requireAuth, requireRequestHeader, requireSessionCsrf, logout);
router.put("/account", requireAuth, requireRequestHeader, requireSessionCsrf, updateProfile);
router.patch("/account/password", requireAuth, requireRequestHeader, requireSessionCsrf, changePassword);
router.delete("/account", requireAuth, requireRequestHeader, requireSessionCsrf, deleteAccount);

router.get("/activity", requireAuth, getActivity);
router.get("/notifications", requireAuth, getNotifications);
router.patch(
  "/notifications/:id/read",
  requireAuth,
  requireRequestHeader,
  requireSessionCsrf,
  markNotificationRead
);

export default router;
