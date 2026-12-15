/*
 * Minimal UI primitives styled by src/index.css. Everything renders inside an
 * element with ROOT_CLASS, so the plug's styles can't touch host elements.
 */
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { clsx } from "clsx";
import { Loader2, X } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { useTranslation } from "@/hooks/useTranslation";

export const ROOT_CLASS = "care-auth-fe";

type ButtonVariant = "outline" | "primary" | "ghost" | "danger";

export function Button({
  variant = "outline",
  icon = false,
  block = false,
  loading = false,
  className,
  children,
  disabled,
  type = "button",
  ...props
}: ComponentProps<"button"> & {
  variant?: ButtonVariant;
  icon?: boolean;
  block?: boolean;
  loading?: boolean;
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={clsx(
        "cau-btn",
        `cau-btn--${variant}`,
        icon && "cau-btn--icon",
        block && "cau-btn--block",
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="cau-spinner" aria-hidden />}
      {children}
    </button>
  );
}

export function Field({
  label,
  id,
  ...props
}: ComponentProps<"input"> & { label: string; id: string }) {
  return (
    <div className="cau-field">
      <label className="cau-label" htmlFor={id}>
        {label}
      </label>
      <input id={id} className="cau-input" {...props} />
    </div>
  );
}

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        {/* Portals render outside the plug's root, so they carry it too. */}
        <DialogPrimitive.Overlay className={clsx(ROOT_CLASS, "cau-overlay")} />
        <DialogPrimitive.Content className={clsx(ROOT_CLASS, "cau-dialog")}>
          <div>
            <DialogPrimitive.Title className="cau-dialog-title">
              {title}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="cau-dialog-description">
              {description}
            </DialogPrimitive.Description>
          </div>
          {children}
          <DialogPrimitive.Close asChild>
            <Button
              variant="ghost"
              icon
              className="cau-dialog-close"
              aria-label={t("close")}
            >
              <X aria-hidden />
            </Button>
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
