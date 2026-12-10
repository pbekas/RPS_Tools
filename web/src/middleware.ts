import { withAuth } from "next-auth/middleware";

export default withAuth({
  pages: { signIn: "/login" },
});

export const config = {
  matcher: [
    "/",
    "/calls/:path*",
    "/queue",
    "/ops",
    "/logs",
    "/coaching",
    "/settings",
    "/users",
    "/contracts",
    "/contracts/:path*",
    "/time-clock",
    "/time-clock/:path*",
    "/assets",
    "/assets/:path*",
    "/api/assets",
    "/api/assets/:path*",
    "/api/time-clock/:path*",
    "/api/calls/:path*",
    "/api/call-logs/:path*",
    "/api/coaching/:path*",
    "/api/uploads",
    "/api/flags/:path*",
    "/api/qa/:path*",
    "/api/users/:path*",
    "/api/topics/:path*",
  ],
};
