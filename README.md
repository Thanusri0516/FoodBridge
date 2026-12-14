# NourishBridge — Surplus Food Rescue Platform (MERN Stack)

NourishBridge connects restaurants, bakeries, grocers, and individual donors with nearby NGOs and volunteers to rescue surplus food before it expires.

## Tech Stack
- **MongoDB** + **Mongoose** (`2dsphere` GeoJSON geospatial index, atomic `findOneAndUpdate` reservations)
- **Express.js** (REST API, Server-Sent Events `/api/events`, static React SPA serving)
- **React.js** + **Vite** (`client/` SPA with Proximity Radar SVG map, live countdowns, modals)
- **Node.js**

## Features
- **Post Surplus Food**: Create listings with quantity, unit, category, dietary tags, pickup address/coordinates, instructions, and expiry time.
- **Browse Nearby Donations**: MongoDB `$geoWithin` / `$centerSphere` filtering + Haversine distance calculation, radius/category/dietary/search filters, and an interactive **Proximity Radar** SVG map.
- **Atomic Claim & Reserve**: Quantity-aware reservations using MongoDB conditional `findOneAndUpdate` prevent double-booking or over-claiming, generating a `NB-XXXX` pickup verification code.
- **Pickup & Delivery Tracking**: Validated finite state machine (`reserved -> picked_up -> in_transit -> delivered`, or `cancelled`/`expired`) with an immutable `StatusEvent` audit trail.
- **Impact Dashboard & History**: Real-time metrics for meals rescued, food weight saved (kg), CO₂e emissions avoided, rescue success rate, category breakdown, and full ledger.
- **Automatic Expiry**: Dual-layer expiry enforcement via a 15-second background sweeper (`src/domain/expiry.js`) and read/write-time guards.

## Quick Start

### Production (Express serves built React app)
```bash
npm run build
npm start
# Open http://127.0.0.1:3000
```
Set `MONGODB_URI` to connect to a local or Atlas MongoDB instance; if omitted and no local `mongod` is running on port `27017`, an embedded MongoDB instance starts automatically for local demos.

### Development (Express + Vite HMR)
```bash
npm run dev
npm --prefix client run dev
# Open http://127.0.0.1:5173
```

## Run Tests
```bash
npm test
```
