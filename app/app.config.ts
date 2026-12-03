export default defineAppConfig({
  // Fallbacks used until the workspace loads from the API. The live values are
  // editable in Settings → Workspace.
  app: {
    name: 'Studio 3 tačke',
    tagline: 'Clay, classes and invoices in one place.'
  },

  /*
   * Nuxt UI, made iOS-like by default (docs/style.md). The colours come from
   * main.css (--ui-* mapped onto Apple's system values); here are the shapes:
   * pill buttons, filled 10px fields without borders, 14px sheets, menus and
   * toasts as floating platters. A page should rarely need to restyle a
   * Nuxt UI component itself.
   */
  ui: {
    colors: {
      primary: 'brand',
      neutral: 'ink'
    },

    button: {
      slots: {
        base: 'rounded-full font-semibold transition-[background-color,opacity,transform] duration-150 active:scale-[0.97] motion-reduce:active:scale-100'
      },
      variants: {
        size: {
          xs: { base: 'px-2.5 py-1 text-xs gap-1' },
          sm: { base: 'px-3 py-1.5 text-[13px] gap-1.5 pointer-coarse:min-h-9' },
          md: { base: 'px-4 py-2 text-[15px] gap-1.5 lg:py-1.5 lg:text-sm pointer-coarse:min-h-11' },
          lg: { base: 'px-5 py-3 text-[17px] gap-2 pointer-coarse:min-h-12' },
          xl: { base: 'px-6 py-3.5 text-[17px] gap-2 min-h-[50px]' }
        }
      },
      compoundVariants: [
        // White glyphs on the tint, in both themes (Apple's filled buttons)
        { color: 'primary', variant: 'solid', class: 'text-white hover:bg-primary/90 active:bg-primary/80' },
        { color: 'error', variant: 'solid', class: 'text-white' },
        { color: 'success', variant: 'solid', class: 'text-white' },
        // Gray "tinted" buttons: a fill, no ring
        { color: 'neutral', variant: 'outline', class: 'ring-0 bg-elevated text-highlighted hover:bg-accented/70' },
        { color: 'neutral', variant: 'soft', class: 'bg-elevated text-highlighted hover:bg-accented/70' },
        { color: 'neutral', variant: 'ghost', class: 'text-highlighted hover:bg-elevated' },
        { color: 'primary', variant: 'ghost', class: 'hover:bg-primary/10' },
        { color: 'primary', variant: 'soft', class: 'bg-primary/12 hover:bg-primary/18' }
      ]
    },

    input: {
      slots: {
        base: 'rounded-control'
      },
      variants: {
        size: {
          md: { base: 'px-3 py-2 text-[15px] lg:py-1.5 lg:text-sm gap-1.5' },
          lg: { base: 'px-3.5 py-2.5 text-[17px] gap-2' }
        }
      },
      defaultVariants: { variant: 'soft' }
    },
    textarea: {
      slots: { base: 'rounded-control' },
      variants: {
        size: {
          md: { base: 'px-3 py-2 text-[15px] lg:text-sm gap-1.5' }
        }
      },
      defaultVariants: { variant: 'soft' }
    },
    select: {
      slots: {
        base: 'rounded-control',
        content: 's3t-elevated rounded-xl bg-default/95 backdrop-blur-xl ring-0 shadow-[var(--s3t-sheet-shadow)]',
        item: 'rounded-md'
      },
      variants: {
        size: {
          md: { base: 'px-3 py-2 text-[15px] lg:py-1.5 lg:text-sm gap-1.5' }
        }
      },
      defaultVariants: { variant: 'soft' }
    },
    selectMenu: {
      slots: {
        base: 'rounded-control',
        content: 's3t-elevated rounded-xl bg-default/95 backdrop-blur-xl ring-0 shadow-[var(--s3t-sheet-shadow)]',
        item: 'rounded-md'
      },
      variants: {
        size: {
          md: { base: 'px-3 py-2 text-[15px] lg:py-1.5 lg:text-sm gap-1.5' }
        }
      },
      defaultVariants: { variant: 'soft' }
    },
    inputMenu: {
      slots: {
        base: 'rounded-control',
        content: 's3t-elevated rounded-xl bg-default/95 backdrop-blur-xl ring-0 shadow-[var(--s3t-sheet-shadow)]',
        item: 'rounded-md'
      },
      defaultVariants: { variant: 'soft' }
    },
    inputNumber: {
      slots: { base: 'rounded-control' },
      defaultVariants: { variant: 'soft' }
    },
    formField: {
      slots: {
        label: 'text-footnote font-normal text-muted',
        description: 'text-footnote text-muted',
        help: 'text-footnote text-muted',
        error: 'text-footnote'
      }
    },
    switch: {
      slots: {
        base: 'data-[state=unchecked]:bg-accented',
        label: 'font-normal'
      },
      compoundVariants: [
        // iOS switches are green when on
        { color: 'primary', class: { base: 'data-[state=checked]:bg-sys-green' } }
      ]
    },
    checkbox: {
      slots: {
        base: 'rounded-full',
        label: 'font-normal'
      }
    },

    card: {
      slots: {
        root: 'rounded-section',
        header: 'p-4',
        body: 'p-4',
        footer: 'p-4'
      },
      variants: {
        variant: {
          outline: { root: 'bg-default ring-0 divide-y divide-default' }
        }
      }
    },

    modal: {
      slots: {
        overlay: 'bg-(--s3t-overlay)',
        content: 's3t-elevated rounded-sheet ring-0 shadow-[var(--s3t-sheet-shadow)] divide-y-0 bg-(--s3t-elevated)',
        title: 'text-headline',
        description: 'text-footnote'
      }
    },
    slideover: {
      slots: {
        overlay: 'bg-(--s3t-overlay)',
        content: 's3t-elevated ring-0 sm:shadow-[var(--s3t-sheet-shadow)] divide-y-0 bg-(--s3t-elevated)',
        title: 'text-headline',
        description: 'text-footnote'
      }
    },
    drawer: {
      slots: {
        overlay: 'bg-(--s3t-overlay)',
        content: 's3t-elevated ring-0 bg-(--s3t-elevated) rounded-t-sheet',
        handle: 'bg-fill! w-9! h-[5px]!',
        title: 'text-headline',
        description: 'text-footnote'
      }
    },
    popover: {
      slots: {
        content: 's3t-elevated rounded-xl ring-0 bg-(--s3t-elevated)/95 backdrop-blur-xl shadow-[var(--s3t-sheet-shadow)]'
      }
    },
    dropdownMenu: {
      slots: {
        content: 's3t-elevated min-w-48 rounded-xl ring-0 bg-(--s3t-elevated)/95 backdrop-blur-xl shadow-[var(--s3t-sheet-shadow)] divide-y-0 p-1',
        group: 'p-0 not-first:mt-1 not-first:pt-1 not-first:border-t-[0.5px] not-first:border-default',
        item: 'rounded-md py-2 lg:py-1.5 text-[15px] lg:text-sm',
        label: 'text-footnote'
      }
    },
    tooltip: {
      slots: {
        content: 'rounded-md bg-(--s3t-elevated) ring-0 shadow-[var(--s3t-sheet-shadow)] text-caption-1 h-auto py-1'
      }
    },
    toast: {
      slots: {
        root: 's3t-elevated rounded-2xl ring-0 bg-(--s3t-elevated)/90 backdrop-blur-xl shadow-[var(--s3t-sheet-shadow)] px-4 py-3',
        title: 'text-subhead font-semibold',
        description: 'text-footnote'
      }
    },

    badge: {
      slots: {
        base: 'rounded-full font-semibold'
      }
    },
    alert: {
      slots: {
        root: 'rounded-section',
        title: 'text-subhead font-semibold',
        description: 'text-footnote'
      },
      compoundVariants: [
        { color: 'neutral', variant: 'subtle', class: { root: 'bg-default ring-0 text-highlighted' } }
      ]
    },
    skeleton: {
      base: 'rounded-md bg-elevated'
    },
    tabs: {
      slots: {
        list: 'rounded-[9px] bg-elevated p-0.5',
        indicator: 'rounded-[7px] bg-default shadow-[0_3px_8px_rgb(0_0_0/12%),0_3px_1px_rgb(0_0_0/4%)]',
        trigger: 'font-medium data-[state=active]:text-highlighted'
      }
    },

    dashboardPanel: {
      slots: {
        root: 'lg:not-last:border-e-0'
      }
    },
    dashboardSidebar: {
      slots: {
        root: 'border-e-0'
      }
    }
  }
})
