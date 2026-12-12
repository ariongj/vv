// The staff roles every runtime audit signs in with: the reserved administrator
// as coordinator of one Center with the other roles, a coordinator of every
// Center, and the coordinator of a second Center, so the checks can prove what
// each may and may not do. Fictional addresses only.
export const QA_ROLE_ASSIGNMENTS = JSON.stringify({
  "admin@demo.example.com": {
    roles: ["coordinator", "finance", "privacy", "auditor"],
    centerIds: ["center-prishtina"],
  },
  "national@demo.example.com": { roles: ["coordinator"], centerIds: ["*"] },
  "prizren@demo.example.com": { roles: ["coordinator"], centerIds: ["center-prizren"] },
});
