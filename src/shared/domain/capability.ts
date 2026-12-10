/** What a user may do; `can` in Auth & Session decides, and the API enforces. */
export type Capability =
  | 'viewReporting'
  | 'viewInsights'
  | 'viewImprovement'
  | 'editTenantConfiguration'
  | 'requestInsightsRun'
  | 'giveAnomalyFeedback'
  | 'writeImprovementTickets'
  | 'readAccessRequests'
  | 'manageTenants'
  | 'submitAccessRequest';
