<script setup lang="ts">
import type { Product, SalesPoint } from '~/composables/useSales'

/**
 * Products & Shops — the short catalogue (name, price) the sale form picks
 * from, and the places her work is sold: the studio, and the shops that
 * sell it for her. Tap one to rename, re-price or archive it.
 */
const api = useSales()
const { can } = useAuth()
const { confirm } = useConfirm()
const toast = useToast()
const { products, salesPoints, refresh } = useLookups()

const loading = ref(true)
onMounted(async () => {
  await refresh('products', 'salesPoints')
  loading.value = false
})

const showArchived = ref(false)

/** "The studio and 2 shops", "The studio only" */
const shopsLabel = computed(() => {
  const shops = salesPoints.value.filter(p => !p.archived && p.kind !== 'studio').length
  return shops ? `The studio and ${shops} ${shops === 1 ? 'shop' : 'shops'}` : 'The studio only'
})
const visibleProducts = computed(() => products.value.filter(p => showArchived.value || !p.archived))
const visiblePoints = computed(() => salesPoints.value.filter(p => showArchived.value || !p.archived))
const anyArchived = computed(() => products.value.some(p => p.archived) || salesPoints.value.some(p => p.archived))

/* One sheet for both: a product (name, price) or a sales point (name, note) */
const sheet = reactive({
  open: false,
  what: 'product' as 'product' | 'point',
  id: null as string | null,
  name: '',
  price: '',
  note: '',
  archived: false
})
const saving = ref(false)

function openProduct(p: Product | null) {
  Object.assign(sheet, { open: true, what: 'product', id: p?.id ?? null, name: p?.name ?? '', price: p?.price === null || !p ? '' : numberInput(p.price), note: '', archived: p?.archived ?? false })
}

function openPoint(p: SalesPoint | null) {
  Object.assign(sheet, { open: true, what: 'point', id: p?.id ?? null, name: p?.name ?? '', price: '', note: p?.note ?? '', archived: p?.archived ?? false })
}

const isStudio = computed(() => sheet.what === 'point' && salesPoints.value.find(p => p.id === sheet.id)?.kind === 'studio')

async function save() {
  const name = sheet.name.trim()
  if (!name || saving.value) {
    return
  }
  saving.value = true
  try {
    if (sheet.what === 'product') {
      const price = sheet.price.trim() ? parseQuickAmount(sheet.price).amount : null
      const body = { name, price, archived: sheet.archived }
      await (sheet.id ? api.updateProduct(sheet.id, body) : api.addProduct(body))
      await refresh('products')
    } else {
      const body = { name, note: sheet.note.trim() || null, archived: sheet.archived, ...(sheet.id ? {} : { kind: 'shop' as const }) }
      await (sheet.id ? api.updateSalesPoint(sheet.id, body) : api.addSalesPoint(body))
      await refresh('salesPoints')
    }
    sheet.open = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}

async function remove() {
  if (!sheet.id || !await confirm({ title: `Delete ${sheet.name}?`, description: 'Only one never sold can go; archive it otherwise.', confirmLabel: 'Delete', color: 'error' })) {
    return
  }
  try {
    if (sheet.what === 'product') {
      await api.removeProduct(sheet.id)
      await refresh('products')
    } else {
      await api.removeSalesPoint(sheet.id)
      await refresh('salesPoints')
    }
    sheet.open = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not delete'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}
</script>

<template>
  <AppPage
    title="Products & Shops"
    back="Sales"
    back-to="/studio/sales"
  >
    <!-- What the sale form picks from -->
    <div
      class="ax-kpis ax-stagger"
      style="--ax-kpis: 3"
    >
      <KpiTile
        label="Products"
        icon="i-lucide-shopping-bag"
        color="indigo"
        :value="loading ? null : products.filter(p => !p.archived).length"
        :foot="loading ? ' ' : `${products.filter(p => !p.archived && p.price !== null).length} with a price`"
      />
      <KpiTile
        label="Sold at"
        icon="i-lucide-store"
        color="tint"
        :value="loading ? null : salesPoints.filter(p => !p.archived).length"
        :foot="loading ? ' ' : shopsLabel"
      />
      <KpiTile
        label="Archived"
        icon="i-lucide-archive"
        color="gray"
        :value="loading ? null : products.filter(p => p.archived).length + salesPoints.filter(p => p.archived).length"
        :foot="anyArchived ? (showArchived ? 'Shown below' : 'Hidden') : 'None'"
        :active="showArchived"
        @click="anyArchived && (showArchived = !showArchived)"
      />
    </div>

    <div class="ax-stagger grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
      <ListSection
        header="Products"
        :count="loading ? null : visibleProducts.length"
        footer="The sale form offers these, at this price; a sale can still change it."
      >
        <SkeletonRows
          v-if="loading"
          :rows="3"
          lined
        />
        <ListRow
          v-for="p in visibleProducts"
          :key="p.id"
          :title="p.archived ? `${p.name} (archived)` : p.name"
          icon="i-lucide-shopping-bag"
          :icon-color="p.archived ? 'gray' : 'indigo'"
          numeric
          :disabled="!can('member')"
          @click="openProduct(p)"
        >
          <template #value>
            <span
              v-if="p.price === null"
              class="text-ink-3"
            >No price</span>
            <template v-else>
              <span class="font-mono text-ink">{{ formatNumber(p.price) }}</span>
              <span class="ms-1 text-[11px] text-ink-3">{{ p.currency }}</span>
            </template>
          </template>
        </ListRow>
        <p
          v-if="!loading && !visibleProducts.length"
          class="px-4 py-3 text-[13px] text-ink-2"
        >
          No products yet.
        </p>
        <ListRow
          v-if="can('member')"
          title="Add Product"
          icon="i-lucide-plus"
          tint
          @click="openProduct(null)"
        />
      </ListSection>

      <ListSection
        header="Sold at"
        :count="loading ? null : visiblePoints.length"
        footer="The studio, and the shops that sell her work."
      >
        <SkeletonRows
          v-if="loading"
          :rows="2"
          avatar
          lined
        />
        <ListRow
          v-for="p in visiblePoints"
          :key="p.id"
          :title="p.archived ? `${p.name} (archived)` : p.name"
          :subtitle="p.note ?? undefined"
          :icon="p.kind === 'studio' ? 'i-lucide-house' : 'i-lucide-store'"
          :icon-color="p.archived ? 'gray' : p.kind === 'studio' ? 'tint' : 'indigo'"
          :value="p.kind === 'studio' ? 'Studio' : 'Shop'"
          :disabled="!can('member')"
          @click="openPoint(p)"
        />
        <ListRow
          v-if="can('member')"
          title="Add Shop"
          icon="i-lucide-plus"
          tint
          @click="openPoint(null)"
        />
      </ListSection>
    </div>

    <ListSection v-if="anyArchived">
      <ListRow
        :title="showArchived ? 'Hide Archived' : 'Show Archived'"
        icon="i-lucide-archive"
        tint
        @click="showArchived = !showArchived"
      />
    </ListSection>

    <FormSlideover
      v-model:open="sheet.open"
      :title="sheet.id ? (sheet.what === 'product' ? 'Edit Product' : 'Edit Shop') : (sheet.what === 'product' ? 'New Product' : 'New Shop')"
      :loading="saving"
      :disabled="!sheet.name.trim()"
      :delete-label="sheet.id && !isStudio ? 'Delete' : undefined"
      @submit="save"
      @delete="remove"
    >
      <ListSection>
        <FieldRow label="Name">
          <UInput
            v-model="sheet.name"
            variant="none"
            autocapitalize="sentences"
            :placeholder="sheet.what === 'product' ? 'Mug' : 'Shop name'"
            class="w-full"
            :ui="{ base: 'px-0 text-end' }"
          />
        </FieldRow>
        <FieldRow
          v-if="sheet.what === 'product'"
          label="Price"
        >
          <UInput
            v-model="sheet.price"
            variant="none"
            inputmode="decimal"
            placeholder="Optional"
            class="min-w-0 flex-1"
            :ui="{ base: 'px-0 text-end tabular-nums' }"
          />
          <span class="ps-1.5 text-body text-ink-2">RSD</span>
        </FieldRow>
        <FieldRow
          v-else
          label="Note"
        >
          <UInput
            v-model="sheet.note"
            variant="none"
            placeholder="Address, terms…"
            class="w-full"
            :ui="{ base: 'px-0 text-end' }"
          />
        </FieldRow>
        <FieldRow
          v-if="sheet.id && !isStudio"
          label="Archived"
        >
          <USwitch v-model="sheet.archived" />
        </FieldRow>
      </ListSection>
    </FormSlideover>
  </AppPage>
</template>
