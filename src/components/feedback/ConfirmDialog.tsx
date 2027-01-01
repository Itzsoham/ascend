import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/form-controls';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  requireTypedPhrase?: string;
  onConfirm: () => Promise<void> | void;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  requireTypedPhrase,
  onConfirm,
}: ConfirmDialogProps) {
  const [typed, setTyped] = useState('');
  const [pending, setPending] = useState(false);

  const phraseMatches = !requireTypedPhrase || typed.trim() === requireTypedPhrase;

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setTyped('');
      setPending(false);
    }
    onOpenChange(nextOpen);
  };

  const handleConfirm = async () => {
    if (!phraseMatches || pending) return;
    setPending(true);
    try {
      await onConfirm();
      handleClose(false);
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {destructive && (
              <AlertTriangle
                className="h-5 w-5 text-[var(--status-danger)] shrink-0"
                aria-hidden="true"
              />
            )}
            <span>{title}</span>
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {requireTypedPhrase && (
          <div className="space-y-2">
            <Label htmlFor="confirm-typed-phrase">
              Type <code className="font-mono-tabular font-semibold">{requireTypedPhrase}</code> to
              proceed
            </Label>
            <Input
              id="confirm-typed-phrase"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={requireTypedPhrase}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
        )}

        <DialogFooter>
          <Button
            variant="secondary"
            onClick={() => handleClose(false)}
            disabled={pending}
            autoFocus={destructive}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? 'danger' : 'primary'}
            onClick={() => void handleConfirm()}
            disabled={!phraseMatches || pending}
          >
            {pending ? 'Working...' : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
