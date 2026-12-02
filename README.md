# Swiss Realty Group pipeline

A private pipeline board for BJ Everson at Swiss Realty Group in Columbus. Buyers, sellers, and property-management referrals move through a visual funnel and a drag-and-drop board. Notion stays the database. This app reads it and, when a card changes stage, writes that stage back.

The board groups many stages into a short set of phases, and each card still shows its exact stage name. Deals whose Notion page has not been edited for more than 7 days turn gold. More than 21 days turns red. That clock is the page's last edited time, so any edit resets it.

## Run the sample board locally

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:3847](http://127.0.0.1:3847).

Leave `NOTION_TOKEN` unset. Sign in with the password `swiss-demo` (or with `APP_PASSWORD` if you set one). The gold banner means the names are examples. Dragging a card updates it only in this server's memory, and a restart or a free-host sleep clears those moves. **Reset sample board** puts the examples back.

```bash
npm test
npm run build
npm start
```

`npm start` listens on `PORT`, or 3000 when `PORT` is unset.

## What you can do

- Switch among Buyers, Sellers, and PM Referrals.
- Read the funnel: counts, dollars, and the share of deals that reach the next phase.
- Drag a card to another stage on a computer. On a phone, tap a card, then tap the stage column. The bar at the bottom can move a card too.
- Buyer and seller dollars are Price. Est. GCI shows when that property has a number. Referral dollars are the Fee Estimate already stored in Notion. The app does not recompute the per-unit fee.

Drop a logo file at `public/logo.svg` and redeploy. Until then the header keeps a labeled logo slot.

Buyers and Sellers read the Contacts database by default (`PIPELINE_SOURCE=contacts`). A contact is the card. Funnel Type chooses the tab, and Funnel Stage is the column. Contacts with a type and no stage sit in Unassigned. Contacts with no type sit in Unsorted on the Buyers tab; choosing Buyer or Seller writes Funnel Type and the first stage. Set `PIPELINE_SOURCE=deals` to use the Deals database again.

`CONTACTS_DATASOURCE_ID` defaults to `9d8e8a3a-1f72-4524-bd60-1485dd828463`. Live mode reads Funnel Stage options from Notion and keeps that order. The built-in lists are only the known names used to tell buyer stages from seller stages. "2. Contacted" stays on the buyer board. Sellers use "2b. Listing Consult Scheduled".

Card names stored as "Last, First" display as "First Last". The contact fields are Mobile Phone, Relationship Tier, Lead Status, Last Contact Date, Days Since Contact, Next Follow-Up Date, and the Deals relation. A missing field stays blank. Last Contact Date accepts a date, formula, or rollup; otherwise Days Since Contact is used, then the page's last edited time. The Deals relation adds price, property, and Est. GCI when that page can be read.

Contact Type hides a person only when every value is a non-client type. The default exclude list is `CPA|Lender|Contractor`. Investor Buyer, Buyer, Seller, and any type whose name contains "client" always stay. A contact with no Contact Type still shows in Unsorted. If Funnel Type is empty, Buyer or Seller or an Investor Buyer Contact Type can label the card "Likely buyer" or "Likely seller". That label is not written until you choose a side. `EXCLUDE_LEAD_STATUSES` and `EXCLUDE_RELATIONSHIP_TIERS` stay empty until you set exact option names.

Checklist and portal tokens use rich text properties named Closing Checklist and Portal Token on the contact page when `PIPELINE_SOURCE=contacts`. If either property is missing, that feature stays in server memory.

Each tab lists open people with no edit or contact for `ATTENTION_DAYS` (default 14), most neglected first. Goals and This week stay inside the app and do not send email.

People is the contact book: search, tier, lead status, and follow-ups, plus birthdays and anniversaries in the next 30 days. Open any card or row for the record. Edits save only the fields you changed. Log a touch to add a Touchpoints row and update Last Contact Date and Next Follow-Up Date. Copy a buyer or seller intake link from the record. The public form is `/intake/<portal token>`.

Emails lists suggested notes. Copy one or open it in Gmail. The app does not send mail. Contacts with Do Not Email checked, or with no email, are skipped. `GET /api/email-queue` uses the same sign-in, or `Authorization: Bearer` when `EMAIL_QUEUE_TOKEN` is set.

This week can show the next 14 days from `GOOGLE_CALENDAR_ICS_URL`. Leave it blank and the page explains where to copy the secret iCal address. The address is never written to the log.

If Touchpoints or Client Intake & Screening is not shared with the integration, that part says to share the database with the Swiss-pipeline connection. A missing contact property stays blank and is called out, and the rest of the record still opens.

Phase groups live in `lib/phases.ts`. A stage Notion adds later shows up on its own, in the nearest phase, without a code change. Rename a group in that file when you want a different funnel.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `APP_PASSWORD` | Required for live mode | Shared password for the login screen |
| `NOTION_TOKEN` | Required for live mode | Internal integration secret. Blank runs sample mode |
| `DEAL_DATASOURCE_ID` | Required for buyers and sellers | Deals data source. `collection://` is accepted |
| `PM_DATASOURCE_ID` | Required for PM referrals | PM Referrals data source |
| `NOTION_VERSION` | No | Defaults to `2026-03-11` |

Known data source IDs for this workspace:

- Deals: `66b3b235-5da7-4905-9a5e-211c5505f844`
- PM Referrals: `2cb45da0-0ac3-4abd-8c00-2dcaaa5bb40f`

The Deals database page id (`4c385d90c10b4d5daf12db5553fee379`) is a different id. Use the data source id. In Notion: database menu, Manage data sources, Copy data source ID.

Optional property names, if a column was renamed. Separate deal-type values with `|`.

| Variable | Default |
| --- | --- |
| `DEAL_NAME_PROP` | `Deal Name` |
| `BUYER_STAGE_PROP` | `Buyer Stage` |
| `SELLER_STAGE_PROP` | `Seller Stage` |
| `DEAL_TYPE_PROP` | `Deal Type` |
| `BUYER_DEAL_TYPES` | `Buyer\|Dual / Both Sides` |
| `SELLER_DEAL_TYPES` | `Seller (Listing)\|Dual / Both Sides` |
| `PRICE_PROP` | `Price` |
| `PROBABILITY_PROP` | `Probability %` |
| `CLIENTS_PROP` | `Client(s)` |
| `PROPERTY_PROP` | `Property` |
| `CLOSING_DATE_PROP` | `Closing Date (Scheduled)` |
| `LIST_DATE_PROP` | `List Date` |
| `GCI_PROP` | `Est. GCI` |
| `NEXT_STEP_PROP` | `Next Step` |
| `PM_NAME_PROP` | `Name` |
| `PM_STAGE_PROP` | `Stage` |
| `PM_FEE_PROP` | `Fee Estimate` |
| `PM_PROPERTY_PROP` | `Property` |
| `PM_NEXT_STEP_PROP` | `Next Step` |
| `PM_UNITS_PROP` | `Units` |
| `PM_SOURCE_PROP` | `Source` |

Buyer and seller views include `Dual / Both Sides`. Moving a buyer card writes Buyer Stage only.

Probability values from 0 through 1 are treated as fractions (`0.4` displays as 40%). Larger numbers are already percent points.

Copy `.env.example` to `.env` for local live mode. Do not commit `.env` or the integration secret.

## Live mode

The browser talks only to this app. The Notion token stays on the server.

1. Open [Notion integrations](https://www.notion.so/my-integrations) and create an internal integration. Copy the secret into `NOTION_TOKEN`.
2. On the Deals database, open the menu, choose Connections, and add that integration. Do the same for PM Referrals. Share the Contacts and Properties databases too if card subtitles should show linked names.
3. Copy each data source ID into `DEAL_DATASOURCE_ID` and `PM_DATASOURCE_ID`.
4. Set `APP_PASSWORD` to a password you will type on the login screen.
5. Restart the app. The header reads `PIPELINE · NOTION` when the token and at least one database ID are set.

On startup the app reads each stage property from the Notion schema. If the property is a **status**, the update is `{ "status": { "name": "7. Active Search" } }`. If it is a **select**, the update is `{ "select": { "name": "Vetting" } }`. Option order comes from that schema, so a new option appears as its own column.

## Deploy on Render's free web service

This is one Node service (`render.yaml`). The free instance sleeps after about 15 minutes without traffic and wakes on the next visit. The first screen says the pipeline is waking up. Render may also show its own loading page before the app answers. Sleep is expected. No paid Render service, database, or disk is required.

1. Push this repository to GitHub or GitLab.
2. In the Render dashboard, choose **New → Blueprint**.
3. Select the repository. Render reads `render.yaml` and creates a **free** web service named `swiss-realty-pipeline` in Ohio.
4. When Render asks for environment variables, set `APP_PASSWORD`. Leave `NOTION_TOKEN` empty for sample data, or paste the integration secret for the live board. The blueprint already sets `DEAL_DATASOURCE_ID` and `PM_DATASOURCE_ID`.
5. Deploy. The health check is `GET /api/health`.
6. Open the `onrender.com` URL, wait through the wake-up, and sign in.

Changing an environment variable restarts the service. Sample-mode drags disappear when the free instance sleeps, because they live in memory. Live-mode stage changes are stored in Notion and survive sleep.

Free-tier limits that matter: 512 MB RAM, 750 free instance hours per workspace per month, and an ephemeral disk. This app does not write a database of its own.

To deploy without the blueprint: New → Web Service, Node runtime, plan **Free**, build command `npm ci && npm run build`, start command `npm start`, health check path `/api/health`, then the same environment variables.
