<script setup lang="ts">
import type { CategoryPayload, Direction, ExpenseGroup, MoneyCategory } from '~/composables/useMoney'

/**
 * A category: what money came in for or went out on. Renamed freely;
 * archived rather than deleted once lines use it.
 */
const props = defineProps<{
  category: MoneyCategory | null
  /** A new one starts on this side */
  direction?: Direction
}>()

const emit = defineEmits<{
  saved: [MoneyCategory]
  removed: [MoneyCategory]
}>()

const open = defineModel<boolean>('open', { default: false })

const api = useMoney()
const { can } = useAuth()
const { confirm } = useConfirm()
const toast = useToast()

/** A few icons that fit a ceramics studio's money */
const ICONS = [
  'i-lucide-hand', 'i-lucide-graduation-cap', 'i-lucide-ticket', 'i-lucide-cake', 'i-lucide-building-2',
  'i-lucide-amphora', 'i-lucide-circle-plus', 'i-lucide-house', 'i-lucide-zap', 'i-lucide-megaphone',
  'i-lucide-palette', 'i-lucide-wrench', 'i-lucide-armchair', 'i-lucide-package', 'i-lucide-shopping-bag',
  'i-lucide-users', 'i-lucide-car', 'i-lucide-coffee', 'i-lucide-flame', 'i-lucide-circle-minus', 'i-lucide-tag'
]

const form = reactive({
  name: '',
  direction: 'expense' as Direction,
  group: 'other' as ExpenseGroup,
  icon: 'i-lucide-tag' as string,
  archived: false
})

watch(() => [open.value, props.category] as const, ([isOpen, category]) => {
  if (!isOpen) {
    return
  }
  Object.assign(form, category
    ? { name: category.name, direction: category.direction, group: category.group ?? 'other', icon: category.icon ?? 'i-lucide-tag', archived: category.archived }
    : { name: '', direction: props.direction ?? 'expense', group: 'other', icon: 'i-lucide-tag', archived: false })
}, { immediate: true })

const saving = ref(false)

async function save() {
  if (!form.name.trim()) {
    return
  }
  saving.value = true
  const body: CategoryPayload = {
    name: form.name.trim(),
    direction: form.direction,
    // Only an expense has a group (fixed, marketing, payouts…)
    ...(form.direction === 'expense' ? { group: form.group } : {}),
    icon: form.icon,
    archived: form.archived
  }
  try {
    emit('saved', props.category ? await api.updateCategory(props.category.id, body) : await api.addCategory(body))
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save the category'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}

async function remove() {
  const category = props.category
  if (!category) {
    return
  }
  const ok = await confirm({
    title: `Delete ${category.name}?`,
    description: 'Only a category no line uses can be deleted. One in use is archived instead.',
    confirmLabel: 'Delete',
    color: 'error',
    icon: 'i-lucide-trash-2'
  })
  if (!ok) {
    return
  }
  try {
    await api.removeCategory(category.id)
    emit('removed', category)
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not delete the category'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}
</script>

<template>
  <FormSlideover
    v-model:open="open"
    :title="category ? 'Edit Category' : 'New Category'"
    :submit-label="category ? 'Save' : 'Add'"
    :loading="saving"
    :disabled="!form.name.trim()"
    :delete-label="category && can('admin') ? 'Delete Category' : undefined"
    @submit="save"
    @delete="remove"
  >
    <div class="flex flex-col items-center gap-3 pt-2">
      <IconTile
        :icon="form.icon"
        :color="category ? tileColorOf(category.color) : (form.direction === 'income' ? 'green' : 'red')"
        size="lg"
      />
      <SegmentedControl
        v-model="form.direction"
        label="Direction"
        :items="[
          { value: 'income' as const, label: 'Income', icon: 'i-lucide-arrow-down-left', class: 'text-money-in' },
          { value: 'expense' as const, label: 'Expense', icon: 'i-lucide-arrow-up-right', class: 'text-money-out' }
        ]"
      />
      <p
        v-if="category"
        class="text-[12px] text-ink-3"
      >
        Fixed once lines use it.
      </p>
    </div>

    <ListSection>
      <FieldRow label="Name">
        <UInput
          v-model="form.name"
          variant="none"
          placeholder="Required"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
        />
      </FieldRow>
      <FieldRow
        v-if="form.direction === 'expense'"
        label="Group"
      >
        <USelect
          v-model="form.group"
          :items="EXPENSE_GROUPS.map(g => ({ label: g.label, value: g.value, icon: g.icon }))"
          variant="none"
          class="w-full"
          :ui="{ base: 'justify-end text-end', value: 'text-end' }"
          aria-label="Group"
        />
      </FieldRow>
    </ListSection>

    <ListSection
      header="Icon"
      padded
    >
      <div
        class="grid grid-cols-7 gap-2"
        role="radiogroup"
        aria-label="Icon"
      >
        <button
          v-for="icon in ICONS"
          :key="icon"
          type="button"
          role="radio"
          :aria-checked="form.icon === icon"
          class="flex aspect-square items-center justify-center rounded-full outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-data/40"
          :class="form.icon === icon ? 'bg-data-soft text-data-ink shadow-[inset_0_0_0_1.5px_var(--ax-data)]' : 'bg-well text-ink-2 hover:bg-pill active:bg-pill'"
          :aria-label="icon.replace('i-lucide-', '')"
          @click="form.icon = icon"
        >
          <UIcon
            :name="icon"
            class="size-5"
          />
        </button>
      </div>
    </ListSection>

    <ListSection
      v-if="category"
      footer="Hidden from new lines; the lines that use it keep it."
    >
      <FieldRow label="Archived">
        <USwitch v-model="form.archived" />
      </FieldRow>
    </ListSection>
  </FormSlideover>
</template>
