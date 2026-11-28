// Used by `ng build --configuration production,pathrouting`
// (angular.json swaps this file in with "fileReplacements").
// Electron uses PATH routing too (URLs look like /files). That only
// survives a reload with the custom protocol (npm run prod:protocol).
// break:routing uses this build to show what fails without it.
export const environment = {
  electronUsesHashRouting: false,
};
