// The design system (ADR-0013). Feature and app code import UI only from here.
export { Button, type ButtonProps, type ButtonSize, type ButtonVariant } from './Button'
export { Checkbox, type CheckboxProps } from './Checkbox'
export { DelayedSkeleton, type DelayedSkeletonProps } from './DelayedSkeleton'
export { SKELETON_DELAY_MS, useDelayed } from './useDelayed'
export { EmptyState, type EmptyStateProps } from './EmptyState'
export { ErrorSummary, type ErrorSummaryItem, type ErrorSummaryProps } from './ErrorSummary'
export { FieldErrorMessage, FieldHint, FieldLabel } from './Field'
export { IconButton, type IconButtonProps } from './IconButton'
export { InlineAlert, type AlertTone, type InlineAlertProps } from './InlineAlert'
export { PageHeader, type PageHeaderProps } from './PageHeader'
export { ProgressLine } from './ProgressLine'
export { PasswordField, type PasswordFieldProps } from './PasswordField'
export { SegmentedControl, type SegmentedControlProps, type SegmentedOption } from './SegmentedControl'
export { Skeleton, type SkeletonProps } from './Skeleton'
export { Stack, type Space, type StackProps } from './Stack'
export { TextField, type TextFieldProps } from './TextField'
export { UiProvider } from './UiProvider'
export { BREAKPOINTS, useMinWidth, type Breakpoint } from './breakpoints'
export { BottomTabs, type BottomTabsAction, type BottomTabsProps } from './BottomTabs'
export { ButtonLink, type ButtonLinkProps } from './Button'
export { NavList, type NavItem, type NavListProps } from './NavList'
export { Popover, type PopoverProps } from './Popover'
export { Toggletip, type ToggletipProps } from './Toggletip'
export { Sheet, type SheetProps } from './Sheet'
export { ConfirmDialog, type ConfirmDialogProps } from './ConfirmDialog'
export { CopyButton, type CopyButtonProps } from './CopyButton'
export { DataList, type DataListColumn, type DataListProps, type DataListRow } from './DataList'
export { DescriptionList, type DescriptionItem, type DescriptionListProps } from './DescriptionList'
export { Disclosure, type DisclosureProps } from './Disclosure'
export { SearchField, type SearchFieldProps } from './SearchField'
export { StatusBadge, type StatusBadgeProps } from './StatusBadge'
export {
  LESSON_STATUS,
  STUDENT_STATUS,
  type LessonStatus,
  type StatusEntry,
  type StatusTone,
  type StudentStatus,
} from './status/statusMap'
export { TextArea, type TextAreaProps } from './TextArea'
export { TagInput, TagList, type TagInputProps, type TagListProps } from './TagInput'
export { addTags, type TagEntry, type TagEntryError, type TagLimits } from './tagEntry'
export { cx } from './cx'
export { ToastRegion, type ToastRegionProps } from './Toast'
export { TOAST_STACK_VAR, TOAST_TIMEOUT_MS, toast, type ToastAction } from './toastQueue'
export { UnsavedChangesGuard, type UnsavedChangesGuardProps } from './UnsavedChangesGuard'
export { blocksNavigation } from './blocksNavigation'
// Not in this barrel, so its React Aria ComboBox and Virtualizer stay in the lazy chunks of its users (the student's first
// visit budget, NFR-PERF-03): `ComboBox` is imported from './ComboBox' (T-M2.6).
