SHARESPACE — DIGITAL RESOURCE MANAGEMENT
Firebase-connected shared workspace application

IMPORTANT FIRST-TIME SETUP
1. Open Firebase Console > Authentication > Sign-in method.
2. Enable Email/Password.
3. Open Firestore Database > Rules.
4. Replace the rules with the complete contents of FIRESTORE_RULES.txt and click Publish.
5. Host this folder using HTTPS or a local development server. Do not open index.html directly with file://.
6. Create an account. The account that creates a workspace becomes its Administrator.
7. Share the invitation code shown to the administrator. Other users create accounts and join with that code.

WHAT THIS VERSION FIXES
- Workspace, administrator member, invitation, and user profile are created in one atomic Firestore batch.
- Joining validates the invitation and parent workspace before writing membership.
- Joining is safer to retry if a member record was created during an earlier partial attempt.
- The signed-in account must have a matching users/{uid} profile and workspaces/{workspaceId}/members/{uid} record.
- The app displays a specific message when the parent workspace document or member record is missing.
- Firestore rules restrict profile edits, prevent users from changing their own workspace role, and require a valid invitation for new members.
- Firebase password quota errors explain that repeated retries should stop temporarily.

FIRESTORE DATA STRUCTURE
users/{uid}
workspaces/{workspaceId}
  members/{uid}
  resources/{resourceId}
  requests/{requestId}
  loans/{loanId}
  activity/{activityId}
workspaceInvites/{inviteCode}

IMPORTANT RECOVERY NOTE
If a workspace's parent document is already missing but its subcollection member documents remain, publishing rules cannot recreate that parent document. The administrator must restore the workspace document with the correct workspace ID, ownerUid, name, and joinCode. Do not delete existing member documents. If you see the app's "parent workspace document is missing" message, check the exact document path first.

FEATURES
- Firebase Authentication (email/password).
- Cloud Firestore shared workspace data.
- Workspace creation and invitation-code joining.
- Administrator inventory management and request approvals.
- Member resource requests.
- Shared members, resources, requests, checkouts, and activity.
- Live Firestore listeners.
- Detailed Activity page with searchable and filterable workspace history.
- Activity records include the actor, action type, description, resource, and Firestore timestamp.
- Members can create audit records for their own actions; only administrators can edit or delete history.

LIMITATIONS
This is a student project starter, not a production-audited system. Inventory approval/checkout operations should be converted to Firestore transactions or trusted server functions to prevent simultaneous approvals from over-allocating inventory. Add invitation expiry, abuse protection, and fuller role-based UI restrictions before public production use. Never put Firebase Admin SDK credentials in browser code.

TECHNOLOGIES
HTML5, CSS3, JavaScript modules, Firebase Authentication, Cloud Firestore.


TROUBLESHOOTING UPDATE
The members subcollection rules allow a signed-in user to read only their own
member document before joining. This is required because the join flow checks
whether that user's membership document already exists before writing it.
Other members' documents remain readable only to existing workspace members.
After replacing FIRESTORE_RULES.txt in Firebase Console, click Publish and
reload the website. Make sure the rules are published in project
sharespace-38149, database (default).


ACTIVITY HISTORY UPDATE
This version adds an Activity page to the sidebar. It records resource additions, edits, and
deletions; member resource requests; request approvals and rejections; and item returns. The
dashboard still shows the five most recent events. The Activity page provides the full history
with search and action-type filters.

IMPORTANT: Publish the complete updated FIRESTORE_RULES.txt in Firebase Console >
Firestore Database > Rules for project sharespace-38149, database (default). This update
allows any signed-in workspace member to create an activity record for their own action,
while keeping activity history readable only by workspace members and editable/deletable
only by administrators. Existing activity records are preserved.


IN-APP NOTIFICATIONS
--------------------
This version adds a notification bell in the workspace header. Notifications are stored in Cloud Firestore under each workspace's notifications collection and are specific to the receiving member. The unread count updates live across signed-in devices.

Notification events:
- Administrators receive an in-app notification when a member submits a resource request.
- Members receive an in-app notification when an administrator approves or rejects their request. An approval message confirms that the checkout is ready.
- Open a notification to mark it as read and go to the Requests page. Use "Mark all read" to clear the unread count.

IMPORTANT FIRESTORE SETUP
-------------------------
Before deploying this version, open Firebase Console > Firestore Database > Rules for the sharespace-38149 project. Replace the complete rules with the updated FIRESTORE_RULES.txt included in this ZIP, then click Publish. The new rules allow each member to read only notifications addressed to their own account, create workflow notifications for other members of the same workspace, and update only their own read status.

After publishing the rules, upload the updated website files to your hosting provider. Existing inventory, requests, activity history, and low-stock settings remain in their existing collections.


NEW FEATURES IN THIS VERSION

Analytics and CSV reports
- Reports show requests created this month, fulfillment rate, most requested resource, overdue checkouts, and the most active requester.
- Category request chart and inventory availability chart update from live workspace data.
- Export CSV report downloads workspace metrics, resources, members, and requests.

Due dates and overdue tracking
- New checkouts receive a due date seven days after approval.
- Checkouts automatically display Due soon (within two days) or Overdue based on the due date.
- Administrators can use Change due date in Checkouts to adjust a return date.
- Older checkout records without a structured dueDate continue to use their existing due field when the browser can parse it.

Advanced resource search
- Search checks resource name, category, and location. Filter by category, availability, and storage location; sort by name, available quantity, total quantity, or category.

Member management
- Search members by name, email, or role and filter by role. Administrators can change another member's role or remove them from the workspace.
- Members with active checkouts cannot be removed until those items are returned. The signed-in administrator cannot remove or demote their own account through this screen.
- The updated Firestore rules permit administrators to change another member's role while preserving member self-service profile restrictions.

IMPORTANT DEPLOYMENT STEP
Because member role management changes Firestore permissions, replace the entire Firestore Rules content in Firebase Console with this version and click Publish before testing the new features. Keep the Firebase project set to sharespace-38149. Then upload all updated website files.


SWEETALERT2
ShareSpace uses SweetAlert2 (version 11) for styled toast notifications, confirmation dialogs, and the administrator due-date picker. The SweetAlert2 CSS and JavaScript are loaded from jsDelivr CDN, so an internet connection is required for these enhanced dialogs. The existing in-page toast remains as a fallback if the library cannot load.


NEW FEATURES IN THIS UPDATE
- Members receive an in-app notification when an administrator changes their role.
- Removed members receive a workspace removal notice and are returned to workspace setup. Their workspace membership is deleted and access to workspace pages and ChatSpace is revoked.
- ChatSpace is a real-time workspace-wide message area. Members and administrators can post messages; new messages notify administrators or workspace members as appropriate.
- Firestore rules include access controls for ChatSpace and administrator-managed workspace removal.
IMPORTANT: Publish the updated FIRESTORE_RULES.txt in Firebase Console > Firestore Database > Rules before deploying this version. Test role changes, member removal, and ChatSpace using separate test accounts.
