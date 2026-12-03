<script setup lang="ts">
import type { CategoryPayload, Direction, MoneyCategory } from '~/composables/useMoney'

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
  icon: 'i-lucide-tag' as string,
  archived: false
})

watch(() => [open.value, props.category] as const, ([isOpen, category]) => {
  if (!isOpen) {
    return
  }
  Object.assign(form, category
    ? { name: category.name, direction: category.direction, icon: category.icon ?? 'i-lucide-tag', archived: category.archived }
    : { name: '', direction: props.direction ?? 'expense', icon: 'i-lucide-tag', archived: false })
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
    :title="category ? `Edit ${category.name}` : 'New category'"
    :loading="saving"
    :disabled="!form.name.trim()"
    @submit="save"
  >
    <UFormField
      label="Name"
      required
    >
      <UInput
        v-model="form.name"
        class="w-full"
      />
    </UFormField>

    <UFormField
      label="Direction"
      :help="category ? 'Fixed once lines use it.' : undefined"
    >
      <div class="grid grid-cols-2 gap-0.5 rounded-lg bg-elevated/70 p-0.5">
        <button
          v-for="option in [{ value: 'income' as const, label: 'Income', icon: 'i-lucide-arrow-down-left' }, { value: 'expense' as const, label: 'Expense', icon: 'i-lucide-arrow-up-right' }]"
          :key="option.value"
          type="button"
          class="flex h-7 items-center justify-center gap-1 rounded-md text-xs font-medium transition-colors"
          :class="form.direction === option.value ? 'bg-default text-highlighted shadow-sm' : 'text-muted hover:text-default'"
          @click="form.direction = option.value"
        >
          <UIcon
            :name="option.icon"
            class="size-3.5"
          />
          {{ option.label }}
        </button>
      </div>
    </UFormField>

    <UFormField label="Icon">
      <div class="flex flex-wrap gap-1">
        <button
          v-for="icon in ICONS"
          :key="icon"
          type="button"
          class="flex size-8 items-center justify-center rounded-md transition-colors"
          :class="form.icon === icon ? 'bg-primary/15 text-primary ring-1 ring-primary/40' : 'bg-elevated/60 text-muted hover:text-default'"
          :aria-label="icon.replace('i-lucide-', '')"
          @click="form.icon = icon"
        >
          <UIcon
            :name="icon"
            class="size-4"
          />
        </button>
      </div>
    </UFormField>

    <USwitch
      v-if="category"
      v-model="form.archived"
      label="Archived"
      description="Hidden from new lines; the lines that use it keep it."
    />

    <template
      v-if="category && can('admin')"
      #footer
    >
      <div class="flex w-full items-center gap-2">
        <UButton
          color="error"
          variant="ghost"
          icon="i-lucide-trash-2"
          label="Delete"
          :disabled="saving"
          @click="remove"
        />
        <span class="ml-auto" />
        <UButton
          label="Cancel"
          color="neutral"
          variant="outline"
          :disabled="saving"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="form-slideover"
          label="Save"
          :loading="saving"
          :disabled="!form.name.trim()"
        />
      </div>
    </template>
  </FormSlideover>
</template>
