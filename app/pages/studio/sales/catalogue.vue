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
    <ListSection
      header="Products"
      footer="The sale form offers these, at this price; a sale can still change it."
    >
      <ListRow
        v-for="p in visibleProducts"
        :key="p.id"
        :title="p.archived ? `${p.name} (archived)` : p.name"
        :value="p.price === null ? 'No price' : formatMoney(p.price, p.currency)"
        numeric
        :disabled="!can('member')"
        @click="openProduct(p)"
      />
      <p
        v-if="!loading && !visibleProducts.length"
        class="px-4 py-3 text-subhead text-muted"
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
      footer="The studio, and the shops that sell her work."
    >
      <ListRow
        v-for="p in visiblePoints"
        :key="p.id"
        :title="p.archived ? `${p.name} (archived)` : p.name"
        :subtitle="p.note ?? undefined"
        :icon="p.kind === 'studio' ? 'i-lucide-house' : 'i-lucide-store'"
        :icon-color="p.kind === 'studio' ? 'tint' : 'indigo'"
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
          <span class="ps-1.5 text-body text-muted">RSD</span>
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
