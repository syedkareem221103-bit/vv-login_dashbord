// ------------------------------------------------------------
// shared/types.ts
// Types used by BOTH the server and the browser code.
// Sharing them means the server and browser always agree on
// what the data looks like - TypeScript warns us if they don't.
// ------------------------------------------------------------

// The user info we send to the browser (never includes the password!)
export type UserRole = "passenger" | "driver" | "admin";

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  phoneNumber: string | null;
  dept: string;
  role: UserRole;
  createdAt: string;
}

// What the browser sends to POST /api/signup
export interface SignupBody {
  name: string;
  email: string;
  phoneNumber: string;
  smsConsent?: boolean;
  dept?: string;
  password: string;
}

export interface AdminSignupBody {
  name: string;
  email: string;
  phoneNumber: string;
  smsConsent?: boolean;
  password: string;
  accessCode: string;
}

// What the browser sends to POST /api/login
export interface LoginBody {
  email: string;
  password: string;
  dept?: string;
  portal?: "passenger" | "admin";
}

// What the browser sends to PUT /api/account
export interface UpdateAccountBody {
  name: string;
  email: string;
  dept?: string;
  currentPassword: string;
}

export interface ChangePasswordBody {
  currentPassword: string;
  newPassword: string;
}

export interface DeleteAccountBody {
  password: string;
}

export interface ActivityItem {
  id: string;
  title: string;
  description: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  readAt: string | null;
  type?: NotificationType;
}

export type NotificationType =
  | "general"
  | "booking"
  | "booking_confirmation"
  | "trip_start"
  | "bus_approaching";

export type BusType = "seater" | "semi-sleeper" | "sleeper" | "ac-sleeper";
export type SeatLayout = string[][];

export interface RouteStop {
  name: string;
  lat: number;
  lng: number;
  offsetMinutes: number;
}

export interface BusRecord {
  busNumber: string;
  operatorName: string;
  busType: BusType;
  totalSeats: number;
  seatLayout: SeatLayout;
  driverId: string | null;
}

export const PASSENGER_GENDERS = [
  "woman",
  "man",
  "non_binary",
  "other",
  "prefer_not_to_say",
] as const;
export type PassengerGender = (typeof PASSENGER_GENDERS)[number];

export const ACCESSIBILITY_NEEDS = [
  "wheelchair_access",
  "boarding_assistance",
  "mobility_assistance",
  "visual_assistance",
  "hearing_assistance",
  "other",
] as const;
export type AccessibilityNeed = (typeof ACCESSIBILITY_NEEDS)[number];

export interface PassengerDetails {
  name: string;
  age: number;
  gender: PassengerGender;
  accessibilityNeeds: AccessibilityNeed[];
  accessibilityNote?: string;
}

export interface RouteRecord {
  origin: string;
  destination: string;
  stops: RouteStop[];
  departureTime: string;
  arrivalTime: string;
  baseFare: number;
  assignedBusId: string;
}

export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";
export type BookingStatus = "pending" | "confirmed" | "boarded" | "cancelled" | "completed";

export interface BookingRecord {
  userId: string;
  routeId: string;
  travelDate: string;
  seatsBooked: string[];
  passengerDetails?: PassengerDetails;
  totalAmount: number;
  paymentStatus: PaymentStatus;
  bookingStatus: BookingStatus;
  ticketCode: string;
}

export interface BusSummary {
  id: string;
  busNumber: string;
  operatorName: string;
  busType: BusType;
  totalSeats: number;
  seatLayout: SeatLayout;
}

export interface RouteSearchResult {
  id: string;
  origin: string;
  destination: string;
  stops: RouteStop[];
  departureTime: string;
  arrivalTime: string;
  baseFare: number;
  travelDate: string;
  bus: BusSummary;
  bookedSeats: string[];
  availableSeats: number;
}

export interface TicketRoute {
  id: string;
  origin: string;
  destination: string;
  stops: RouteStop[];
  departureTime: string;
  arrivalTime: string;
  baseFare: number;
  bus: BusSummary;
}

export interface MyBooking {
  id: string;
  routeId: string;
  route: TicketRoute | null;
  travelDate: string;
  seatsBooked: string[];
  passengerDetails?: PassengerDetails;
  totalAmount: number;
  paymentStatus: PaymentStatus;
  bookingStatus: BookingStatus;
  ticketCode: string;
  createdAt: string;
}

export interface BookingReceipt {
  id: string;
  routeId: string;
  travelDate: string;
  seatsBooked: string[];
  passengerDetails: PassengerDetails;
  totalAmount: number;
  paymentStatus: PaymentStatus;
  bookingStatus: BookingStatus;
  ticketCode: string;
}

export interface DriverRouteSummary extends TicketRoute {
  bookingCount: number;
}

export interface AdminBusSummary extends BusSummary {
  driverId: string | null;
  driverName: string | null;
}

export interface AdminRouteSummary extends TicketRoute {
  assignedBusId: string;
}

export interface AdminUserSummary {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface AdminOverview {
  buses: AdminBusSummary[];
  routes: AdminRouteSummary[];
  users: AdminUserSummary[];
}

export interface SiteContent {
  aboutTitle: string;
  aboutIntro: string;
  aboutDescription: string;
  howToUse: string[];
  contactMessage: string;
  contactPhone: string;
  contactEmail: string;
  contactAddress: string;
  contactHours: string;
}

export const DEFAULT_SITE_CONTENT: SiteContent = {
  aboutTitle: "About Routezy",
  aboutIntro: "Every journey should be simple, comfortable, and easy to follow.",
  aboutDescription:
    "Routezy helps passengers find bus routes, reserve seats, manage digital tickets, and follow trips with live updates. Drivers can share trip locations and verify tickets, while administrators keep schedules and fleet information up to date.",
  howToUse: [
    "Search buses by origin, destination, and travel date.",
    "Choose a bus and available seats, then enter passenger details to book.",
    "Open My Trips to view your booking status and digital ticket.",
    "Use Live Tracking to follow your bus and check trip notifications.",
  ],
  contactMessage: "Need help with routes, bookings, or your account? Contact our support team.",
  contactPhone: "",
  contactEmail: "",
  contactAddress: "",
  contactHours: "",
};

export interface VerifiedTicket {
  id: string;
  ticketCode: string;
  passengerName: string;
  passengerDetails?: Pick<PassengerDetails, "age" | "accessibilityNeeds" | "accessibilityNote">;
  seatsBooked: string[];
  bookingStatus: BookingStatus;
}

// Every reply from our API has a message, and sometimes a user
export interface ApiResponse {
  message: string;
  user?: PublicUser;
  csrfToken?: string;
  activity?: ActivityItem[];
  notifications?: NotificationItem[];
  unreadCount?: number;
  routes?: RouteSearchResult[];
  bookings?: MyBooking[];
  booking?: BookingReceipt;
  driverRoutes?: DriverRouteSummary[];
  adminOverview?: AdminOverview;
  siteContent?: SiteContent;
  verifiedTicket?: VerifiedTicket;
}
