# Smart Dine Cafe — Shop Owner Handover Guide

This guide covers the features currently present in the application. Complete the production deployment and live smoke test before giving a shop owner the public URL or printing production QR codes.

## 1. Owner account and sign-in

1. Open the deployed Smart Dine Cafe website.
2. Create the restaurant owner account from the registration page, or sign in with the owner account already provisioned.
3. Keep the owner email and password private. Do not share the owner login with customers.

## 2. Configure the cafe

1. Open the Owner Dashboard.
2. Set the cafe's menu categories and menu items, including names, descriptions, prices, veg/non-veg labels and availability.
3. Add tables with clear labels and correct seating capacity.
4. Configure GST/tax only using the rate confirmed by the cafe/accountant.
5. Enter the cafe's UPI ID and payee name if online UPI QR payments will be offered.
6. If guest Wi-Fi is offered, enable Wi-Fi and enter the cafe's own SSID and password. Never use a developer's or another person's Wi-Fi credentials.

## 3. Table QR codes

1. Create the cafe's tables in the Owner Dashboard.
2. Download the QR code for each table.
3. Print and attach each QR code to its matching table.
4. Scan every printed QR using a customer phone and verify that it opens the correct table menu.
5. Print production QR codes only after the final public URL is verified. Changing the public domain later can make previously printed QR codes point to the old URL.

## 4. Customer ordering and kitchen

1. Customer scans the table QR, browses available menu items and places an order.
2. Owner Dashboard receives the order and can manage the order status.
3. Owner can open Staff Management and create separate MANAGER, KITCHEN, WAITER and CASHIER accounts with unique email addresses and temporary passwords. Owner can later change roles, reset a staff password or deactivate an account. Owner can also reset a staff member's password or deactivate their account; both actions revoke existing sessions.
4. Staff members sign in with their own credentials. KITCHEN opens /kitchen, while MANAGER, WAITER and CASHIER open /staff-portal.
5. Kitchen Display refreshes the order queue every five seconds and supports Accept Order, Start Preparing and Mark Ready.
6. Manager can progress orders through permitted lifecycle steps. Waiter can mark READY orders as SERVED. Cashier can confirm payment only after verifying receipt.
7. Staff order APIs are tenant-scoped and omit customer name, phone number and payment method. Never share owner credentials or tokens with staff.
8. Staff can change their own password from Change Password. Password changes and owner resets revoke existing sessions; a forgotten-password recovery flow for owner accounts is not yet available.

## 5. Billing and payments

1. Confirm the order items and totals before taking payment.
2. For UPI orders, customers can scan the generated exact-amount UPI QR in a supported UPI app.
3. UPI QR generation does not confirm settlement automatically. Verify payment in the cafe's UPI/bank app before using the dashboard's manual payment confirmation.
4. Cash payments must also be confirmed by the cafe staff through the owner workflow.
5. Print the bill or use the WhatsApp bill action when the customer's phone number is available.

## 6. Guest Wi-Fi

1. Owner configures the current SSID and password in Wi-Fi settings. The settings response does not send the saved password back to the browser; leaving the password field blank keeps the existing password, and the explicit remove option clears it.
2. Customer scans a table QR and taps Show Wi-Fi Password in the customer menu.
3. The customer can copy the password and join the network in the phone's Wi-Fi settings.
4. Anyone with access to a valid table QR can request the displayed guest Wi-Fi credentials. Use a guest network, not a private administration network.

## 7. Daily operation checklist

- Keep the Owner Dashboard open on the order-management device.
- Keep Kitchen Display open on the kitchen device and sign in with a dedicated KITCHEN account.
- Give manager, waiter and cashier separate accounts matching their duties.
- Review new orders and update their status promptly.
- Confirm payment only after checking the cash/UPI receipt.
- Keep menu availability and prices current.
- Do not share owner credentials or expose database/API secrets.

## 8. Backup and support

- Take a PostgreSQL custom-format backup with `powershell -ExecutionPolicy Bypass -File .\scripts\backup-postgres.ps1`.
- Test a restore only into a new isolated database, for example: `powershell -ExecutionPolicy Bypass -File .\scripts\restore-postgres-to-new-db.ps1 -BackupFile .\backups\smartdine-YYYYMMDD-HHMMSS.dump -TargetDatabase smartdine_restore_check1`.
- The restore script refuses to use a target database unless its name starts with `smartdine_restore_`, and it refuses to overwrite an existing target.
- Verify the backup hash and restored table count. These scripts have been added but must be run in the target environment before claiming backup/restore has been tested.
- Never reset, truncate or recreate the production database as a troubleshooting shortcut.
- Record the deployment URL, owner contact, backup schedule and recovery contact in the shop's private operations record. Do not place passwords or API keys in this document.

## Handover readiness

This guide is not proof that the production deployment is complete. Before handover, verify the live website, customer QR ordering, owner order management, kitchen screen, bill printing, payment confirmation, guest Wi-Fi reveal and database backup/restore against the deployed environment.
