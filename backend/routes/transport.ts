import { Router } from "express";
import {
  assignBusDriver,
  createBus,
  createRoute,
  getAdminOverview,
  updateUserRole,
} from "../controllers/adminController";
import {
  createBooking,
  getMyBookings,
  verifyBooking,
  verifyBookingByCode,
} from "../controllers/bookingController";
import { searchRoutes } from "../controllers/routeController";
import { getDriverRoutes } from "../controllers/driverController";
import { getSiteContent, updateSiteContent } from "../controllers/siteContentController";
import {
  requireAuth,
  requireRequestHeader,
  requireRole,
  requireSessionCsrf,
} from "../middleware/auth";

const router = Router();

router.get("/site-content", getSiteContent);
router.get("/routes/search", searchRoutes);
router.get("/driver/routes", requireAuth, requireRole("driver", "admin"), getDriverRoutes);
router.post("/bookings", requireAuth, requireRequestHeader, requireSessionCsrf, createBooking);
router.get("/bookings/my", requireAuth, getMyBookings);
router.post(
  "/bookings/verify",
  requireAuth,
  requireRequestHeader,
  requireSessionCsrf,
  requireRole("driver", "admin"),
  verifyBookingByCode
);
router.patch(
  "/bookings/:id/verify",
  requireAuth,
  requireRequestHeader,
  requireSessionCsrf,
  requireRole("driver", "admin"),
  verifyBooking
);
router.post(
  "/buses",
  requireAuth,
  requireRequestHeader,
  requireSessionCsrf,
  requireRole("admin"),
  createBus
);
router.post(
  "/routes",
  requireAuth,
  requireRequestHeader,
  requireSessionCsrf,
  requireRole("admin"),
  createRoute
);
router.get("/admin/overview", requireAuth, requireRole("admin"), getAdminOverview);
router.patch(
  "/admin/site-content",
  requireAuth,
  requireRequestHeader,
  requireSessionCsrf,
  requireRole("admin"),
  updateSiteContent
);
router.patch(
  "/admin/users/:id/role",
  requireAuth,
  requireRequestHeader,
  requireSessionCsrf,
  requireRole("admin"),
  updateUserRole
);
router.patch(
  "/admin/buses/:id/driver",
  requireAuth,
  requireRequestHeader,
  requireSessionCsrf,
  requireRole("admin"),
  assignBusDriver
);

export default router;
