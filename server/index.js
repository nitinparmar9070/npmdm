import { createAdminApp } from './adminApp.js';
import { createCustomerApp } from './customerApp.js';

const ADMIN_PORT = Number(process.env.ADMIN_PORT || 4200);
const CUSTOMER_PORT = Number(process.env.CUSTOMER_PORT || 4100);
const BIND_HOST = process.env.BIND_HOST || '0.0.0.0';

const adminApp = createAdminApp();
const customerApp = createCustomerApp();

adminApp.listen(ADMIN_PORT, BIND_HOST, () => {
  console.log(`npsuremdm SaaS Admin Console listening on http://${BIND_HOST}:${ADMIN_PORT}`);
});

customerApp.listen(CUSTOMER_PORT, BIND_HOST, () => {
  console.log(`npsuremdm Customer UEM Portal listening on http://${BIND_HOST}:${CUSTOMER_PORT}`);
});
