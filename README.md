# FoodBridge — Surplus Food Redistribution Platform

**FoodBridge** is a full-stack MERN (MongoDB, Express.js, React.js, Node.js) web platform that connects restaurants, bakeries, grocery stores, and individual food donors with nearby NGOs and volunteer drivers to redistribute surplus food before it spoils.

---

## Features & Functionality

1. **Authentication & Role-Based Access (JWT)**
   - User registration and login using `bcryptjs` password hashing and JSON Web Tokens (`jsonwebtoken`).
   - Three distinct user roles: **Donor**, **NGO**, and **Volunteer**.
   - Role-based API middleware (`requireAuth`, `requireRole`) and role-aware frontend navigation (inaccessible tabs are hidden based on the signed-in role).
   - Pre-seeded demo accounts for instant evaluation.

2. **Food Donation Management (Donor)**
   - Post surplus food listings with food name, category, dietary tags, quantity, unit, preparation time, expiry time, pickup address, coordinates, and storage instructions.
   - Edit `available` listings, cancel eligible listings, and track live status updates.

3. **Nearby Food Discovery (NGO)**
   - Discover available food nearby using browser geolocation or neighborhood presets powered by MongoDB `2dsphere` geospatial queries and Haversine distance calculation.
   - View listings as food cards with live expiry countdown timers and as interactive pins on a **Leaflet** map.
   - Filter by food category, distance radius, expiry window, and search query.

4. **Atomic Food Reservation**
   - NGOs claim available donations via atomic MongoDB `findOneAndUpdate` operations (`status: 'available'`, `expires_at > now`) to prevent double reservations and expired claims.
   - Claimed listings are immediately removed from the available pool and assigned a `FB-XXXX` pickup verification code.

5. **Pickup & Delivery Management (Volunteer & NGO)**
   - Volunteers browse claimed pickup requests showing both the **donor pickup address** and **NGO delivery address**.
   - Volunteers accept requests and update status (`Picked Up`, `Delivered`, or `Delivery Failed`).
   - NGOs confirm final receipt (`Completed`).

6. **Validated Donation Lifecycle**
   - Enforces valid state transitions across the full lifecycle:
     `Available → Claimed → Volunteer Assigned → Picked Up → Delivered → Completed`
     (plus `Expired`, `Cancelled`, and `Delivery Failed`).
   - Records an immutable `StatusEvent` audit trail and displays a progress timeline for every donation.

7. **Automatic Expiry (`node-cron`)**
   - Scheduled `node-cron` background sweeper runs every 15 seconds to mark outdated `available`, `claimed`, and `volunteer_assigned` listings as `expired`.
   - Backend validation blocks reservation, pickup, or delivery of expired food while preserving expired listings for historical reporting.

8. **Donation History & Impact Dashboard**
   - Dynamically aggregates meals rescued, food weight saved (`kg`), CO₂e emissions avoided, rescue success rate, and participating user counts by role from MongoDB.
   - Visualizes 6-month donation trends and provides a filterable donation ledger.

---

## Technologies Used

- **Frontend**: React.js (v19), Vite, Leaflet (interactive maps), CSS3 (cream, forest-green, and gold sustainability-inspired theme)
- **Backend**: Node.js, Express.js, `node-cron`, `jsonwebtoken`, `bcryptjs`, Server-Sent Events (`/api/events`)
- **Database**: MongoDB (Atlas / local) with Mongoose ODM (`2dsphere` GeoJSON index), `mongodb-memory-server` (for tests & local fallback)
- **Testing**: Node.js built-in test runner (`node --test`)

---

## Application Architecture

```text
FriggaCloudLabs/
├── client/                         # React.js + Vite frontend
│   ├── src/
│   │   ├── components/
│   │   │   ├── LandingPage.jsx     # Editorial hero + live mobile preview
│   │   │   ├── BrowseDonations.jsx # Nearby discovery + filters
│   │   │   ├── LeafletMap.jsx      # Interactive Leaflet map & radius circle
│   │   │   ├── PostSurplusForm.jsx # Create & edit surplus food listings
│   │   │   ├── RoleDashboard.jsx   # Donor, NGO, and Volunteer dashboards
│   │   │   ├── ImpactDashboard.jsx # KPIs, 6-month trends chart & ledger
│   │   │   ├── AuthModal.jsx       # Login, registration & demo accounts
│   │   │   └── Modals.jsx          # Atomic claim & audit timeline modals
│   │   ├── App.jsx                 # Role-aware navigation, GPS & SSE updates
│   │   └── api.js                  # Fetch wrapper with JWT Bearer auth
├── src/                            # Express.js + MongoDB backend
│   ├── db/mongo.js                 # MongoDB Atlas/local connection & seeding
│   ├── models/                     # Mongoose schemas (User, Donation, StatusEvent)
│   ├── domain/                     # geo.js, stateMachine.js, expiry.js (node-cron)
│   ├── middleware/auth.js          # JWT verification & role guards
│   ├── services/                   # authService, donationService, impactService
│   ├── server/app.js               # Express app, REST API, SSE & SPA serving
│   └── index.js                    # Server entry point
├── docs/
│   └── CODE0_DEVELOPMENT_LOG.md    # Detailed Code0 AI development log
└── test/                           # Unit & integration tests (node --test)
```

---

## Setup & Installation

### Prerequisites
- **Node.js** `>= 20`
- **MongoDB Atlas** cluster (or local MongoDB running on `127.0.0.1:27017`)

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/Thanusri0516/FoodBridge.git
cd FoodBridge
npm install
npm --prefix client install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and add your MongoDB Atlas connection string:
```env
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/foodbridge?retryWrites=true&w=majority
JWT_SECRET=your-secret-key
PORT=3000
```
> Make sure your IP (or `0.0.0.0/0` for development) is allowed under **MongoDB Atlas → Network Access**.

### 3. Build the React Frontend
```bash
npm run build
```

---

## Instructions to Run the Application

### Production Mode (Express serves API + built React app)
```bash
npm start
```
Open **http://127.0.0.1:3000** in your browser.

### Development Mode (Express + Vite HMR)
```bash
# Terminal 1: Backend API
npm run dev

# Terminal 2: React Dev Server
npm --prefix client run dev
```
Open **http://127.0.0.1:5173**.

### Demo Accounts (Password: `password123`)
| Role | Email | Capabilities |
| :--- | :--- | :--- |
| **Donor** | `donor@foodbridge.org` | Post, edit, cancel, and track surplus food |
| **NGO** | `ngo@foodbridge.org` | Discover nearby food, claim atomically, confirm receipt |
| **Volunteer** | `volunteer@foodbridge.org` | Accept claimed pickups, mark picked up / delivered |

### Run Automated Tests
```bash
npm test
```

---

## Demonstration & Walkthrough

- **Video Demonstration**: [Watch the FoodBridge Demo Video on Google Drive](https://drive.google.com/file/d/1htyTPHI0PqUh8WEkx_5dB-iSIjOylJos/view?usp=drive_link)

### Flow Covered in the Demo
1. **Landing Page**: Displays live rescue metrics (meals rescued, open batches nearby, CO₂e avoided) and an interactive mobile preview of **Ending Soon** listings.
2. **Donor Flow**: Sign in as **Demo Donor**, open **Post Surplus**, publish a food batch with storage instructions and expiry time, and manage it from **Donor Dashboard**.
3. **NGO Flow**: Sign in as **Demo NGO**, open **Browse Nearby**, filter by distance/category/expiry on the **Leaflet map**, and claim a listing atomically to receive a `FB-XXXX` pickup code.
4. **Volunteer Dispatch**: Sign in as **Demo Volunteer**, open **Volunteer Dispatch**, accept the claimed pickup (viewing both donor pickup and NGO delivery addresses), and progress it through `Picked Up → Delivered`.
5. **Completion & Impact**: Sign back in as **Demo NGO** to click **Confirm Receipt** (`Completed`), then view updated KPIs and 6-month trends on **Impact & History**.

---

## AI Development Experience (Code0)

We used the **Code0 VS Code Extension** (`frigga.code0`) throughout the development lifecycle to accelerate schema design, API implementation, React component development, debugging, and automated testing. Rather than accepting generated code blindly, every feature was independently verified against live MongoDB Atlas, production Vite builds, and automated `node --test` suites.

For the full standalone log, see [docs/CODE0_DEVELOPMENT_LOG.md](docs/CODE0_DEVELOPMENT_LOG.md).

### 5 Specific Tasks Where Code0 Was Used

1. **Database Schema Design & MongoDB Atlas Geospatial Integration**
   - *How Code0 helped*: Generated Mongoose schemas (`src/models/User.js`, `src/models/Donation.js`, `src/models/StatusEvent.js`) with a GeoJSON `Point` field (`2dsphere` index) and compound `{ status: 1, expires_at: 1 }` index, plus `src/db/mongo.js` seeding for demo accounts.
   - *Independent verification*: Connected to MongoDB Atlas via `.env` (`readyState === 1` on `foodbridge`), verified `syncIndexes()`, confirmed `3` seeded users and `8` seeded donations, and tested `$geoWithin` / `$centerSphere` + Haversine distance sorting (`src/domain/geo.js`).
   - *Final outcome*: Persistent cloud storage with fast geospatial discovery and immutable audit logging.

2. **JWT Authentication, Role-Based Access & Atomic Reservations**
   - *How Code0 helped*: Implemented `bcryptjs` + `jsonwebtoken` auth services (`src/services/authService.js`), `requireAuth` and `requireRole` middleware (`src/middleware/auth.js`), and atomic `Donation.findOneAndUpdate({ _id, status: 'available', expires_at: { $gt: now } }, ...)` reservation logic (`src/services/donationService.js`).
   - *Independent verification*: Verified via `test/api.integration.test.js` that NGOs receive `403 Forbidden` on `POST /api/donations`, duplicate claims return `409 Conflict`, valid claims generate `FB-XXXX` codes, and all 3 demo accounts log in with `200 OK`.
   - *Final outcome*: Concurrency-safe reservation handling and strict role-based API protection.

3. **React Frontend, Interactive Leaflet Map & Role-Aware Navigation**
   - *How Code0 helped*: Built modular React components (`LandingPage.jsx`, `BrowseDonations.jsx`, `LeafletMap.jsx`, `PostSurplusForm.jsx`, `RoleDashboard.jsx`, `ImpactDashboard.jsx`, `AuthModal.jsx`) and role-aware navigation in `client/src/App.jsx` that hides inaccessible tabs (e.g., hiding **Post Surplus** for NGOs and Volunteers).
   - *Independent verification*: Ran `npm --prefix client run build` (`42` modules bundled into `client/dist/`), verified browser geolocation (`navigator.geolocation`), dynamic radius empty-state recovery, Leaflet marker popups, and role-based tab switching.
   - *Final outcome*: A responsive, cohesive React SPA with interactive mapping and tailored role dashboards.

4. **Debugging Environment, Git Hygiene & MongoDB Atlas Connectivity**
   - *How Code0 helped*: Diagnosed a stale server process port conflict (`Route not found: POST /api/auth/login` on port `3000`), created `.gitignore` and amended the commit to untrack `node_modules/` and `client/dist/`, and resolved a Windows `querySrv ECONNREFUSED` DNS failure by configuring the direct 3-shard `mongodb://` Atlas URI in `.env`.
   - *Independent verification*: Verified `git status` excluded `node_modules/` and `.env` (reducing tracked files to `41`), confirmed live Atlas connectivity (`ac-sryfqzp-shard-00-00.rnv5nph.mongodb.net`), and verified demo logins on the restarted server.
   - *Final outcome*: Clean Git repository and reliable cloud database connectivity.

5. **Lifecycle Validation, `node-cron` Expiry & Automated Testing**
   - *How Code0 helped*: Implemented the finite state machine (`src/domain/stateMachine.js`), `node-cron` background sweeper (`src/domain/expiry.js`), and test suite (`test/geo.test.js`, `test/stateMachine.test.js`, `test/expiry.test.js`, `test/api.integration.test.js`) with deterministic clock injection.
   - *Independent verification*: Ran `npm test` (`node --test test/*.test.js`) and confirmed **8/8 tests passed** with zero failures across geospatial math, state transitions, `sweepExpiredListings`, and the full MERN workflow.
   - *Final outcome*: Verified end-to-end correctness across all core workflows with automated regression coverage.
