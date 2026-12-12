# Deploy FitMetric on Render with MongoDB Atlas

This guide covers the Express app with sign-in, saved readings and goals. A static copy of index.html supports browser storage only. For a portfolio demo, use fictional measurements and test accounts. Review your privacy, consent, data deletion and retention requirements before collecting anyone else's health information.

## 1. Prepare the database

1. In [MongoDB Atlas](https://www.mongodb.com/atlas), create a dedicated project and cluster. Check the displayed price before confirming any service.
2. Create a database user with readWrite access only to the fitmetric database. Use a unique generated password. This user is separate from a FitMetric login.
3. Under Connect, choose Drivers and Node.js. Copy the SRV connection string into your password manager. Set the database name to fitmetric before the query string. URL-encode special characters in the password. Keep this value out of Git, issues, screenshots and chat.

## 2. Create the web service

1. Open the [Render dashboard](https://dashboard.render.com/), select New → Blueprint and connect the GitHub repository. Select branch `feature/fitmetric-dashboard` and the root `render.yaml`. If you merge to main, update the branch in the YAML as well.
2. Enter the Atlas connection string in the secret field for MONGODB_URI. Review the plan and confirm the service. The Blueprint uses Node 24, installs production dependencies, and launches npm start. Automatic deploys are off.
3. In the service's Connect menu, copy the outbound IP ranges. In Atlas Network Access, allow those ranges. Avoid allowing all addresses. If the first deployment ran before Atlas allowed the service, retry it after the change takes effect.
4. Open the Render service URL with /healthz appended. Expect HTTP 200 and a ready value of true. If startup fails, check database permissions, IP ranges, database name and password encoding. Do not post the connection string in logs.

## 3. Verify the release

- Check the HTTPS dashboard. Create a test account, save two synthetic readings, open Analytics and export a CSV.
- Sign out. Verify that guest history has no account readings. Sign in again, check the saved readings and delete the test entries.
- Use a single service instance behind the Render HTTPS proxy. The production configuration trusts one proxy hop, rejects HTTP except for readiness probes, and uses in-process request limits. Revisit proxy trust and use shared rate-limit storage before scaling to more instances.
- A deployment creates a separate data store. Local databases and browser history are not uploaded. There is no password recovery, email verification or self-service account deletion in this version.
- To release a later commit, use Manual Deploy. If verification fails, use the service's rollback control to restore a previously working release. A code rollback does not restore database contents.

## References

- [Render Blueprint specification](https://render.com/docs/blueprint-spec)
- [Render and MongoDB Atlas](https://render.com/docs/connect-to-mongodb-atlas)
- [Atlas cluster connections](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/)
- [Express proxy configuration](https://expressjs.com/en/guide/behind-proxies.html)
