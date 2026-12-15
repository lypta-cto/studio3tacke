export default defineAppConfig({
  // Fallbacks used until the workspace loads from the API. The live values are
  // editable in Settings → Workspace.
  app: {
    name: 'Studio 3 tačke',
    tagline: 'Clay, classes and invoices in one place.'
  },

  // Lucide at Clean's stroke (1.75, not 2); Phosphor `-fill` glyphs are solid
  // and untouched (docs/style.md → Icons)
  icon: {
    customize: (content: string, _name?: string, prefix?: string) =>
      prefix === 'lucide' ? content.replace(/stroke-width="2"/g, 'stroke-width="1.75"') : content
  },

  /*
   * Nuxt UI in the Clean look (docs/style.md). The colours come from
   * tokens.css (--ui-* mapped onto the warm greys and the studio's accent);
   * here are the shapes: 10px buttons and fields, the ink pill for the
   * primary solid button, white menus that float, 16px sheets on the page
   * grey. A page should rarely need to restyle a Nuxt UI component itself.
   */
  ui: {
    colors: {
      primary: 'brand',
      neutral: 'ink'
    },

    button: {
      slots: {
        base: 'rounded-[10px] font-medium transition-[background-color,box-shadow,color,opacity,transform] duration-150 active:scale-[0.97] motion-reduce:active:scale-100'
      },
      variants: {
        size: {
          xs: { base: 'h-6 px-2 text-[11.5px] gap-1' },
          sm: { base: 'h-[30px] px-2.5 text-[12.5px] gap-1.5 pointer-coarse:min-h-9' },
          md: { base: 'h-9 px-3.5 text-[13px] gap-1.5 pointer-coarse:min-h-11 pointer-coarse:text-[14px]' },
          lg: { base: 'h-10 px-4 text-[14px] gap-2 pointer-coarse:min-h-12' },
          xl: { base: 'h-12 px-5 text-[15px] gap-2' }
        }
      },
      compoundVariants: [
        // The ink pill: the one primary action of a screen (Clean's .ax-ink-btn)
        { color: 'primary', variant: 'solid', class: 'rounded-full bg-ink-fill text-on-ink hover:bg-(--wb-accent-hover) active:bg-(--wb-accent-hover) disabled:bg-ink-fill aria-disabled:bg-ink-fill' },
        { color: 'neutral', variant: 'solid', class: 'bg-ink-fill text-on-ink hover:bg-(--wb-accent-hover)' },
        { color: 'error', variant: 'solid', class: 'text-white' },
        { color: 'success', variant: 'solid', class: 'text-white' },
        // The page button: white, a hairline edge (.ax-btn)
        { color: 'neutral', variant: 'outline', class: 'bg-panel text-ink ring-1 ring-inset ring-line-strong hover:bg-subtle' },
        { color: 'neutral', variant: 'soft', class: 'bg-(--wb-fill) text-ink hover:bg-(--wb-fill-strong)' },
        { color: 'neutral', variant: 'subtle', class: 'bg-(--wb-fill) text-ink ring-line hover:bg-(--wb-fill-strong)' },
        { color: 'neutral', variant: 'ghost', class: 'text-ink-2 hover:bg-(--wb-fill) hover:text-ink' },
        { color: 'neutral', variant: 'link', class: 'text-ink-2 hover:text-ink' },
        // The accent as words and soft washes — what the data wants seen
        { color: 'primary', variant: 'soft', class: 'bg-data-soft text-data-ink hover:bg-[color-mix(in_oklab,var(--ax-data)_18%,var(--wb-panel))]' },
        { color: 'primary', variant: 'subtle', class: 'bg-data-soft text-data-ink ring-[color-mix(in_oklab,var(--ax-data)_28%,transparent)]' },
        { color: 'primary', variant: 'ghost', class: 'text-data-ink hover:bg-data-soft' },
        { color: 'primary', variant: 'outline', class: 'text-data-ink ring-[color-mix(in_oklab,var(--ax-data)_40%,transparent)] hover:bg-data-soft' },
        { color: 'primary', variant: 'link', class: 'text-data-ink' }
      ]
    },

    input: {
      slots: {
        base: 'rounded-[9px]'
      },
      variants: {
        size: {
          md: { base: 'px-2.5 py-1.5 text-[13px] gap-1.5 pointer-coarse:py-2.5' },
          lg: { base: 'px-3 py-2.5 text-[15px] gap-2' }
        },
        variant: {
          soft: 'bg-(--wb-fill) hover:bg-(--wb-fill-strong) focus:bg-panel focus:ring-1 focus:ring-inset focus:ring-data disabled:bg-(--wb-fill)'
        }
      },
      defaultVariants: { variant: 'soft' }
    },
    textarea: {
      slots: { base: 'rounded-[9px]' },
      variants: {
        size: {
          md: { base: 'px-2.5 py-1.5 text-[13px] gap-1.5' }
        },
        variant: {
          soft: 'bg-(--wb-fill) hover:bg-(--wb-fill-strong) focus:bg-panel focus:ring-1 focus:ring-inset focus:ring-data'
        }
      },
      defaultVariants: { variant: 'soft' }
    },
    select: {
      slots: {
        base: 'rounded-[9px]',
        content: 'rounded-xl bg-(--wb-raised) ring-0 shadow-float',
        item: 'rounded-lg text-[13px]'
      },
      variants: {
        size: {
          md: { base: 'px-2.5 py-1.5 text-[13px] gap-1.5 pointer-coarse:py-2.5' }
        },
        variant: {
          soft: 'bg-(--wb-fill) hover:bg-(--wb-fill-strong) focus:bg-panel'
        }
      },
      defaultVariants: { variant: 'soft' }
    },
    selectMenu: {
      slots: {
        base: 'rounded-[9px]',
        content: 'rounded-xl bg-(--wb-raised) ring-0 shadow-float',
        item: 'rounded-lg text-[13px]'
      },
      variants: {
        size: {
          md: { base: 'px-2.5 py-1.5 text-[13px] gap-1.5 pointer-coarse:py-2.5' }
        },
        variant: {
          soft: 'bg-(--wb-fill) hover:bg-(--wb-fill-strong) focus:bg-panel'
        }
      },
      defaultVariants: { variant: 'soft' }
    },
    inputMenu: {
      slots: {
        base: 'rounded-[9px]',
        content: 'rounded-xl bg-(--wb-raised) ring-0 shadow-float',
        item: 'rounded-lg text-[13px]'
      },
      variants: {
        variant: {
          soft: 'bg-(--wb-fill) hover:bg-(--wb-fill-strong) focus:bg-panel'
        }
      },
      defaultVariants: { variant: 'soft' }
    },
    inputNumber: {
      slots: { base: 'rounded-[9px]' },
      variants: {
        variant: {
          soft: 'bg-(--wb-fill) hover:bg-(--wb-fill-strong) focus:bg-panel'
        }
      },
      defaultVariants: { variant: 'soft' }
    },
    formField: {
      slots: {
        label: 'text-[12px] font-medium text-ink-2',
        description: 'text-[12px] text-ink-3',
        help: 'text-[12px] text-ink-3',
        error: 'text-[12px]'
      }
    },
    switch: {
      slots: {
        base: 'data-[state=unchecked]:bg-(--wb-fill-strong)',
        label: 'font-normal'
      }
    },
    checkbox: {
      slots: {
        base: 'rounded-[5px]',
        label: 'font-normal'
      }
    },

    card: {
      slots: {
        root: 'rounded-card',
        header: 'p-4',
        body: 'p-4',
        footer: 'p-4'
      },
      variants: {
        variant: {
          outline: { root: 'bg-panel ring-0 shadow-card divide-y divide-default' }
        }
      }
    },

    modal: {
      slots: {
        overlay: 'bg-(--s3t-overlay)',
        content: 'rounded-sheet ring-0 shadow-float divide-y-0 bg-page',
        title: 'text-[14px] font-semibold',
        description: 'text-[12px]'
      }
    },
    slideover: {
      slots: {
        overlay: 'bg-(--s3t-overlay)',
        content: 'ring-0 sm:shadow-float divide-y-0 bg-page',
        title: 'text-[14px] font-semibold',
        description: 'text-[12px]'
      }
    },
    drawer: {
      slots: {
        overlay: 'bg-(--s3t-overlay)',
        content: 'ring-0 bg-page rounded-t-sheet',
        handle: 'bg-(--wb-line-strong)! w-9! h-[5px]!',
        title: 'text-[14px] font-semibold',
        description: 'text-[12px]'
      }
    },
    popover: {
      slots: {
        content: 'rounded-xl ring-0 bg-(--wb-raised) shadow-float'
      }
    },
    dropdownMenu: {
      slots: {
        content: 'min-w-48 rounded-xl ring-0 bg-(--wb-raised) shadow-float divide-y-0 p-1',
        group: 'p-0 not-first:mt-1 not-first:pt-1 not-first:border-t not-first:border-default',
        item: 'rounded-lg py-2 lg:py-1.5 text-[14px] lg:text-[13px]',
        label: 'text-[12px] text-ink-3'
      }
    },
    tooltip: {
      slots: {
        content: 'rounded-md bg-ink-fill text-on-ink ring-0 shadow-float text-[12px] h-auto py-1'
      }
    },
    toast: {
      slots: {
        root: 'rounded-xl ring-0 bg-(--wb-raised) shadow-float px-4 py-3',
        title: 'text-[13px] font-semibold',
        description: 'text-[12px]'
      }
    },

    badge: {
      slots: {
        base: 'rounded-full font-medium'
      }
    },
    alert: {
      slots: {
        root: 'rounded-card',
        title: 'text-[13px] font-semibold',
        description: 'text-[12px]'
      },
      compoundVariants: [
        { color: 'neutral', variant: 'subtle', class: { root: 'bg-panel ring-0 shadow-card text-highlighted' } }
      ]
    },
    skeleton: {
      base: 'rounded-md bg-(--wb-fill-strong)'
    },
    tabs: {
      slots: {
        list: 'rounded-[9px] bg-(--ax-seg) p-0.5',
        indicator: 'rounded-[7px] bg-(--wb-raised) shadow-[0_1px_2px_rgb(0_0_0/8%),0_0_0_0.5px_rgb(0_0_0/6%)]',
        trigger: 'font-medium data-[state=active]:text-highlighted'
      }
    },
    avatar: {
      slots: {
        root: 'bg-pill',
        fallback: 'font-semibold text-ink-2'
      }
    },

    dashboardPanel: {
      slots: {
        root: 'lg:not-last:border-e-0'
      }
    }
  }
})
