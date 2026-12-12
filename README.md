# WAYORA — Every Journey, Better Together

WAYORA is a full-stack collaborative group travel planning platform and real-time Trip Room featuring drag-and-drop itinerary coordination, optimistic concurrency synchronization, deterministic minor-currency group budgeting, contested-slot voting, conflict detection, hybrid recommendations, and a retrieval-grounded AI Travel Concierge powered by Google Gemini.

---

## Architecture Overview

- **Frontend (`src/`)**: React 19 + Vite + React Router v7 + Tailwind CSS v4 + Axios + Socket.IO Client + `@dnd-kit/core` + Recharts + Lucide React.
- **Backend (`server.ts` & `server/`)**: Node.js + Express + Socket.IO + Mongoose ODM + bcryptjs + JWT (`<= 1h` access tokens in memory, rotating `HttpOnly` refresh cookies) + `@google/genai` (`gemini-4-hydrogen`).
- **Database**: MongoDB Atlas via `MONGODB_URI`, with an automatic `mongodb-memory-server` fallback when `MONGODB_URI` is unset for seamless local development and testing.
- **Dataset**: Authored local JSON dataset (`server/data/travelDataset.json`) covering **Kyoto, Japan** and **Amalfi Coast, Italy** with restaurants, activities, attractions, lodging, transit corridors, and weather advisories.

---

## Setup Instructions

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Environment variables** (configure via `.env` or AI Studio **Settings > Secrets**, see `.env.example`):
   - `GEMINI_API_KEY`: Google Gemini API key for server-side AI Travel Concierge.
   - `MONGODB_URI`: MongoDB Atlas connection string (optional in local dev; defaults to in-memory MongoDB engine if omitted).
   - `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`: Signing secrets (random runtime 256-bit fallback generated automatically if omitted).
   - `APP_URL`: Public application URL.
3. **Run development server (port 3000)**:
   ```bash
   npm run dev
   ```
4. **Build and start production server**:
   ```bash
   npm run build
   npm start
   ```

---

## Seed Dataset Instructions

On server boot (`server/config/db.js`), `seedAuthoredDataset()` reads `server/data/travelDataset.json` and idempotently upserts all 21 authored venues (`KYO-*` and `AMA-*`) into the `VenueMetadata` MongoDB collection. Admin users can also validate and upload additional JSON venue arrays from `/admin` (`POST /api/admin/venues/upload`).

---

## Database Schema Documentation (Mongoose Models)

1. **`User`** (`server/models/User.js`): `name`, `email` (unique index), `passwordHash`, `role` (`Viewer | Planner | Leader | Admin`), `preferences` (`dietaryTags`, `budgetCeilingCents`, `homeCity`, `travelStyle`), `refreshTokens` (`tokenHash`, `expiresAt`).
2. **`Trip`** (`server/models/Trip.js`): `name`, `destination`, `startDate`, `endDate`, `totalBudgetCents`, `maxTravelers`, `description`, `inviteCode` (unique index), `owner` (User ref), `members` (`user`, `role`, `weight`), `settings` (`splitMode`, `travelBufferMinutes`, `proximityRadiusKm`), `status`.
3. **`ItineraryItem`** (`server/models/ItineraryItem.js`): `tripId` (indexed), `title`, `description`, `category`, `day`, `startTime`, `endTime`, `costCents`, `venueId`, `location` (`name`, `lat`, `lng`), `status` (`Drafting | Voting | Locked`), `lockedBy`, `version` (optimistic concurrency), `order`.
4. **`VenueMetadata`** (`server/models/VenueMetadata.js`): `venueCode` (unique), `name`, `destination` (indexed), `category`, `description`, `pricePerPersonCents`, `dietaryTags`, `openingTime`, `closingTime`, `coordinates` (`lat`, `lng`), `rating`, `popularityScore`, `neighborhood`, `transitNotes`.
5. **`ChatMessage`** (`server/models/ChatMessage.js`): `tripId` (indexed), `sender`, `senderName`, `senderRole`, `message`, `reactions` (`emoji`, `users`), `timestamp`.
6. **`Interaction`** (`server/models/Interaction.js`): `userId` (indexed), `tripId`, `venueId` (indexed), `interactionType` (`view | save | select | vote | add_to_itinerary`), `weight`, `timestamp`.
7. **`Vote`** (`server/models/Vote.js`): `tripId` (indexed), `slotLabel`, `day`, `startTime`, `endTime`, `options` (`optionId`, `title`, `costCents`, `venueId`, `votes[]`), `deadline`, `status` (`open | resolved | cancelled`), `winningOptionId`, `appliedItemId`.

---

## REST API Reference

| Group | Method & Path | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| Health | `GET /api/health` | Public | Server, DB status & live latency metrics |
| Auth | `POST /api/auth/register` | Public | Register (`Viewer`, `Planner`, `Leader`) |
| Auth | `POST /api/auth/login` | Public | Sign in, sets `HttpOnly` refresh cookie |
| Auth | `POST /api/auth/refresh` | Cookie | Rotate refresh token & issue access JWT |
| Auth | `POST /api/auth/logout` | Cookie | Revoke refresh token session |
| Auth | `GET /api/auth/me` | JWT | Current authenticated profile |
| Auth | `GET /api/auth/admin-status` | Public | Check if initial Admin bootstrap is open |
| Auth | `POST /api/auth/claim-admin` | Public (1x) | First-run Admin account initialization |
| Profile | `PUT /api/users/profile` | JWT | Update name, dietary tags, budget ceiling |
| Trips | `GET /api/trips` | JWT | List owned & joined trips |
| Trips | `POST /api/trips` | Planner+ | Create trip room |
| Trips | `POST /api/trips/join` | JWT | Join trip by `inviteCode` with capacity check |
| Trips | `GET /api/trips/:id` | Trip Member | Full Trip Room state, budget & conflicts |
| Trips | `PUT /api/trips/:id` | Trip Leader | Update trip settings / budget |
| Trips | `DELETE /api/trips/:id` | Trip Leader | Delete trip & associated records |
| Itinerary | `POST /api/trips/:id/items` | Trip Planner+ | Create `Drafting` itinerary item |
| Itinerary | `PATCH /api/trips/:id/items/:itemId` | Trip Planner+ | Edit/move item with `expectedVersion` |
| Itinerary | `PATCH /api/trips/:id/items/:itemId/status` | Planner+ / Leader | Transition `Drafting -> Voting -> Locked` |
| Itinerary | `DELETE /api/trips/:id/items/:itemId` | Planner+ / Leader | Delete unlocked item (Leader overrides lock) |
| Voting | `POST /api/trips/:id/votes` | Trip Leader | Open timed contested-slot vote |
| Voting | `POST /api/trips/:id/votes/:voteId/cast` | Trip Planner+ | Cast single vote (duplicate blocked) |
| Voting | `POST /api/trips/:id/votes/:voteId/resolve` | Trip Leader | Resolve vote & lock winner onto itinerary |
| Budget | `GET /api/trips/:id/budget` | Trip Member | Deterministic budget & split breakdown |
| Budget | `PUT /api/trips/:id/budget/weights` | Trip Leader | Update equal/weighted split weights |
| Chat | `GET /api/trips/:id/chat` | Trip Member | Fetch room message history |
| Chat | `POST /api/trips/:id/chat` | Trip Planner+ | Send room message |
| Chat | `POST /api/trips/:id/chat/:messageId/react` | Trip Member | Toggle emoji reaction |
| AI Concierge | `POST /api/trips/:id/ai/concierge` | Trip Member | Grounded Gemini + hard-constraint query |
| Venues | `GET /api/venues` | JWT | Filter authored venues |
| Venues | `GET /api/venues/transit-weather` | JWT | Destination transit & weather metadata |
| Recs | `GET /api/recommendations` | JWT | Hybrid personalized recommendation rail |
| Recs | `POST /api/recommendations/interactions` | JWT | Record view/save/select/vote interaction |
| Recs | `GET /api/recommendations/evaluate` | JWT | Compute offline Precision@5 benchmark |
| Admin | `GET /api/admin/stats` | Admin | System entity counts |
| Admin | `GET /api/admin/users` | Admin | List all users |
| Admin | `PATCH /api/admin/users/:userId/role` | Admin | Update user role |
| Admin | `POST /api/admin/venues/upload` | Admin | Validate & upsert JSON venue dataset |

---

## WebSocket Event Reference (Socket.IO)

All connections authenticate via `handshake.auth.token` JWT.

- **Client → Server**: `trip:join`, `trip:leave`, `trip:resync`, `item:pin`, `item:move`, `item:lock`, `chat:send`, `chat:typing`, `chat:react`, `vote:open`, `vote:cast`, `vote:resolve`.
- **Server → Client**: `presence:update`, `board:updated`, `sync:conflict`, `chat:message`, `chat:typing`, `chat:reaction`, `vote:updated`, `socket:error`.

---

## Testing Instructions

Run the automated Vitest + Supertest + Socket.IO suite:

```bash
npm test
```

The test suite verifies:
1. **Board state machine** (`Drafting -> Voting -> Locked`, lock restrictions, Leader override).
2. **Budget engine** (integer-cent equal & Hamilton-weighted splits, rounding accuracy, ceiling breach detection).
3. **Constraint matcher & recommendations** (budget, dietary, operating hours + 30 min buffer, 2 km proximity, 40/30/30 ranking, strict zero-relaxation, Precision@5 >= 0.6).
4. **RBAC** (`Viewer`, `Planner`, `Leader`, `Admin` backend enforcement).
5. **Real-time collaboration** (two-client room sync, optimistic concurrency `sync:conflict`, reconnect `trip:resync`).
6. **Contested-slot voting** (duplicate rejection, resolution, automatic itinerary slot locking).
7. **Conflict detection & Auth session rotation/revocation**.

---

## Known Limitations & Retrospective

- **Persistence Mode**: When `MONGODB_URI` is not configured in the environment, WAYORA automatically provisions an in-memory MongoDB engine (`mongodb-memory-server`) so Mongoose schemas, indexes, and queries operate identically; however, data does not persist across full server restarts until a MongoDB Atlas `MONGODB_URI` is provided in **Settings > Secrets**.
- **Single-Node Presence**: Active Socket.IO presence uses an in-memory room map (`roomPresence`), which supports 50+ concurrent planners on a single instance cleanly and can be paired with `@socket.io/redis-adapter` if scaled horizontally across multiple server nodes.
- **Retrospective**: Separating deterministic filtering (`constraintMatcher.js`) and integer-cent financial math (`budgetEngine.js`) from Gemini natural-language generation prevented hallucinations and rounding drift, while sharing a unified `buildTripRoomState()` builder between REST and Socket.IO kept board state, conflicts, and budgets consistent across reconnects.
