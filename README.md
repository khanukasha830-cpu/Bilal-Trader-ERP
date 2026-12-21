# Bilal Trader Distribution ERP

A beverage distribution ERP built with Hono and Cloudflare D1 (SQLite).

Modules: products, inventory, customers, vans and salesmen, morning issuance,
counter POS, spot sales, van settlement, credit and recovery, accounts, reports,
admin, users and logs.

## What you need on the new PC

1. **Node.js 20 or newer** (LTS). Get it from https://nodejs.org and install with the default options.
2. **A terminal**. On Windows use "Command Prompt" or "PowerShell". On macOS use "Terminal".
3. An internet connection for the first `npm install`.

## Install on a new PC (local use)

1. Download the ZIP file `Cola-Next-ERP-Project.zip` and save it on the PC.
2. Right-click the ZIP and choose **Extract All**. Use a short path such as `C:\Cola-Next-ERP`.
3. Open the extracted folder in a terminal:

   ```
   cd C:\Cola-Next-ERP
   ```

4. Install the app packages (one time only):

   ```
   npm install
   ```

5. Start the app:

   ```
   npm run dev
   ```

6. Open this address in the browser: **http://localhost:8787**

The database and demo data are created automatically on the first page load.
The database file is stored locally in the `.wrangler` folder inside the project.
Stop the app with `Ctrl + C` in the terminal. Start it again with `npm run dev`.

## Login accounts

| Role       | Username | Password     |
|------------|----------|--------------|
| Admin      | admin    | Admin@123    |
| Manager    | manager  | Manager@123  |
| Accounts   | accounts | Accounts@123 |
| Salesman   | salesman | Salesman@123 |

**Change all passwords after the first login** (Admin → Users).

## Modules and menu order

1. Dashboard
2. Products and Inventory
3. Customers
4. Vans and Salesmen
5. Morning Issuance
6. Counter POS
7. Spot Sales
8. Van Settlement
9. Credit and Recovery
10. Accounts
11. Reports
12. Admin (users, logs, backup)

The user guide with full screenshots and examples is at `docs/Cola-Next-ERP-User-Guide.pdf`.

## Optional: publish the app on the internet (Cloudflare)

Use one Cloudflare account for the new installation. The steps are:

```
npx wrangler login
npx wrangler d1 create cola-next-erp
```

Copy the `database_id` printed by the last command into `wrangler.jsonc`
(replace the old `database_id`). Then deploy:

```
npx wrangler deploy
```

Open the printed `workers.dev` address. The tables and demo data are created
automatically on the first page load. Change the default passwords at once.

Each installation must use its own Cloudflare D1 database. Do not reuse the
`database_id` from another PC or from the preview site.

## Backup and restore

In the app, open **Admin → Backup**. Download the JSON file and keep it safe.
The JSON file is a copy for records. The app has no import button yet.

To move your local data to another PC, copy the `.wrangler` folder from the old
PC into the same project folder on the new PC. Keep the same folder name on both
PCs. Then start the app again with `npm run dev` on the new PC.

## Build the user guide PDF again (optional)

```
node docs/make-guide.mjs
```

This writes `docs/Cola-Next-ERP-User-Guide.pdf`.
