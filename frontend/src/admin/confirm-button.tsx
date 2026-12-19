import { useState, type ComponentProps, type ReactNode } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'

type Props = Omit<ComponentProps<typeof Button>, 'onClick'> & {
  title: string
  description?: ReactNode
  confirmLabel: string
  onConfirm: () => void
  /** Run onConfirm straight away, without asking (nothing would be lost). */
  skip?: boolean
}

/** A button that asks first in the admin's own dialog, in place of the browser's window.confirm. */
export function ConfirmButton({ title, description, confirmLabel, onConfirm, skip, ...button }: Props) {
  const [open, setOpen] = useState(false)
  const destructive = button.variant === 'destructive' || /delete/i.test(confirmLabel)

  return (
    <>
      <Button type="button" {...button} onClick={() => (skip ? onConfirm() : setOpen(true))} />
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            {description && <AlertDialogDescription>{description}</AlertDialogDescription>}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant={destructive ? 'destructive' : 'default'} onClick={onConfirm}>{confirmLabel}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
