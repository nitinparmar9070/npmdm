# npmdm Azure VM Deployment (Blue-Green CI/CD)

## Branches & Live URLs
| Environment | Git Branch | Owner Admin URL | Customer URL (example `mpa`) | Instant Fallback (Before DNS) |
|---|---|---|---|---|
| **Production** | `main` | `https://npadmin.kritva.com` | `https://mpa.kritva.com` | `https://npadmin.74-225-248-198.sslip.io` / `https://mpa.74-225-248-198.sslip.io` |
| **Staging** | `stage` | `https://stagenpadmin.kritva.com` | `https://stagempa.kritva.com` | `https://stagenpadmin.74-225-248-198.sslip.io` / `https://stagempa.74-225-248-198.sslip.io` |

## Required DNS A Records (`kritva.com`)
Point all 4 records to Azure VM Public IP **`74.225.248.198`**:
- `npadmin` → `74.225.248.198`
- `mpa` → `74.225.248.198`
- `stagenpadmin` → `74.225.248.198`
- `stagempa` → `74.225.248.198`

*(Ensure Azure NSG allows inbound TCP `22`, `80`, and `443`.)*

## Clean Database Mode
Both `prod` and `stage` run with `SKIP_DEMO_SEED=true` (zero demo tenants, devices, or jobs).
Only the 3 SaaS Plans (`Starter`, `Growth`, `Enterprise`), CVE catalog, and 1 Super Admin account are seeded.
Create tenant slug `mpa` from `npadmin.kritva.com` (and `stagenpadmin.kritva.com`) to activate `mpa.kritva.com` / `stagempa.kritva.com`.

## Rollback Command (on VM)
```bash
bash /opt/npmdm/bin/rollback.sh prod
bash /opt/npmdm/bin/rollback.sh stage
```

## Security Checklist
- Rotate the GitHub PAT after setup and delete plaintext `credentials.txt`.
- Change the GitHub repository visibility to **Private**.
- Change the default Super Admin password immediately after first login (and update `/opt/npmdm/shared/{prod,stage}/.env`).
