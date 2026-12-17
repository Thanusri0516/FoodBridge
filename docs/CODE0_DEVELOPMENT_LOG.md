# Code0 AI Development Experience Log — FoodBridge

**Project:** FoodBridge — Surplus Food Redistribution Platform (MERN Stack)  
**Tool Used:** Code0 VS Code Extension (`frigga.code0`)  

This document summarizes five key development activities during the creation of **FoodBridge**, detailing how Code0 assisted, what was independently verified, and the final outcome.

---

## Activity 1: Database Schema Design & MongoDB Atlas Geospatial Integration

- **Context:** FoodBridge needed persistent storage for users, surplus food donations, and status audit logs, along with fast location-based queries to match donors with nearby NGOs.
- **How Code0 Helped:**  
  Code0 generated the Mongoose schemas in `src/models/User.js`, `src/models/Donation.js`, and `src/models/StatusEvent.js`, including a GeoJSON `Point` field (`location`) with a `2dsphere` geospatial index and a compound `{ status: 1, expires_at: 1 }` index. It also scaffolded `src/db/mongo.js` with `seedSampleData()` for demo Donor, NGO, and Volunteer accounts.
- **Independent Verification:**  
  - Connected the application directly to MongoDB Atlas via `.env` (`MONGODB_URI`) and verified `mongoose.connection.readyState === 1` on `foodbridge`.
  - Confirmed `syncIndexes()` created the `2dsphere` index and verified `3` seeded users and `8` seeded donations in Atlas.
  - Tested `$geoWithin` / `$centerSphere` radius queries and Haversine distance sorting (`src/domain/geo.js`) across multiple coordinate presets.
- **Final Outcome:**  
  A production-ready MongoDB Atlas data layer supporting fast geospatial discovery and immutable audit logging.

---

## Activity 2: JWT Authentication, Role-Based Access & Atomic Reservations

- **Context:** The platform required secure authentication for three distinct roles (`donor`, `ngo`, `volunteer`) and concurrency-safe food claiming so two NGOs could never reserve the same donation.
- **How Code0 Helped:**  
  Code0 implemented `bcryptjs` password hashing and JWT token issuance in `src/services/authService.js`, `requireAuth` and `requireRole` Express middlewares in `src/middleware/auth.js`, and the atomic `Donation.findOneAndUpdate({ _id, status: 'available', expires_at: { $gt: now } }, ...)` reservation flow in `src/services/donationService.js`.
- **Independent Verification:**  
  - Executed `test/api.integration.test.js` to confirm that an NGO attempting to post a donation receives `403 Forbidden`.
  - Verified that a second NGO attempting to claim an already-claimed donation receives `409 Conflict`, while the first claim transitions the listing to `claimed` and generates a `FB-XXXX` pickup code.
  - Tested `POST /api/auth/login` against all three seeded demo accounts (`200 OK`).
- **Final Outcome:**  
  Strict role-based API security and race-condition-free reservation handling.

---

## Activity 3: React Frontend, Interactive Leaflet Map & Role-Aware Navigation

- **Context:** We needed a cohesive, sustainability-themed React UI (`client/`) with an editorial landing page, an interactive map for nearby food discovery, and separate dashboards for Donors, NGOs, and Volunteers.
- **How Code0 Helped:**  
  Code0 built modular React components (`LandingPage.jsx`, `BrowseDonations.jsx`, `LeafletMap.jsx`, `PostSurplusForm.jsx`, `RoleDashboard.jsx`, `ImpactDashboard.jsx`, `AuthModal.jsx`) and wired role-aware navigation in `client/src/App.jsx` so tabs like **Post Surplus** are automatically hidden when signed in as an NGO or Volunteer.
- **Independent Verification:**  
  - Ran `npm --prefix client run build` (`vite build`) and confirmed all `42` modules compiled cleanly into `client/dist/` with zero errors.
  - Verified browser geolocation handling (`navigator.geolocation`), dynamic radius empty-state recovery, Leaflet marker popups, and role-based tab switching.
- **Final Outcome:**  
  A responsive, single-page React application with live countdown timers, interactive mapping, and tailored role dashboards.

---

## Activity 4: Debugging Environment, Git Hygiene & Atlas Connectivity

- **Context:** During local testing and GitHub submission, three environment issues surfaced: a `Route not found: POST /api/auth/login` error from a stale server on port `3000`, `node_modules/` binaries exceeding GitHub's 50 MB warning, and a `querySrv ECONNREFUSED` DNS failure when connecting to MongoDB Atlas on Windows.
- **How Code0 Helped:**  
  Code0 diagnosed the port `3000` conflict, created `.gitignore` and amended the Git commit to untrack `node_modules/` and `client/dist/`, and resolved the Windows `c-ares` SRV lookup failure by configuring the direct 3-shard replica-set `mongodb://` URI in `.env` (with `.env.example` kept secret-free).
- **Independent Verification:**  
  - Verified `git status` excluded `node_modules/` and `.env`, reducing the repository footprint from `5,106` objects to `41` tracked source files.
  - Verified live MongoDB Atlas connectivity (`ac-sryfqzp-shard-00-00.rnv5nph.mongodb.net`) and confirmed `POST /api/auth/login` succeeded on the restarted server.
- **Final Outcome:**  
  A clean, secure GitHub repository and a stable MongoDB Atlas connection.

---

## Activity 5: Lifecycle Validation, `node-cron` Expiry & Automated Testing

- **Context:** FoodBridge needed strict enforcement of its donation lifecycle (`available → claimed → volunteer_assigned → picked_up → delivered → completed`, plus `expired`, `cancelled`, `delivery_failed`) and automated expiration of outdated listings.
- **How Code0 Helped:**  
  Code0 implemented the finite state machine in `src/domain/stateMachine.js`, the `node-cron` background sweeper in `src/domain/expiry.js`, and the test suite in `test/geo.test.js`, `test/stateMachine.test.js`, `test/expiry.test.js`, and `test/api.integration.test.js` using deterministic clock injection.
- **Independent Verification:**  
  - Ran `npm test` (`node --test test/*.test.js`) and verified **8/8 tests passed**:
    - Geospatial Haversine & bounding-box tests
    - Valid and invalid status transition tests
    - `sweepExpiredListings` expiring `available`/`claimed` items while preserving `picked_up` items and blocking late claims
    - Full end-to-end MERN lifecycle + MongoDB impact & 6-month trends aggregation
- **Final Outcome:**  
  Verified end-to-end correctness across all core workflows with automated regression coverage.
