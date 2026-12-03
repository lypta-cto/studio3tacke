export default defineAppConfig({
  // Fallbacks used until the workspace loads from the API. The live values are
  // editable in Settings → Workspace.
  app: {
    name: 'Studio 3 tačke',
    tagline: 'Clay, classes and invoices in one place.'
  },

  ui: {
    colors: {
      primary: 'brand',
      neutral: 'ink'
    }
  }
})
