import { Injectable, signal } from '@angular/core';

export interface Toast {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private counter = 0;
  readonly toasts = signal<Toast[]>([]);

  success(message: string, duration = 3500): void { this.add(message, 'success', duration); }
  error(message: string, duration = 5000): void { this.add(message, 'error', duration); }
  info(message: string, duration = 3500): void { this.add(message, 'info', duration); }

  dismiss(id: number): void {
    this.toasts.update(ts => ts.filter(t => t.id !== id));
  }

  private add(message: string, type: Toast['type'], duration: number): void {
    const id = ++this.counter;
    this.toasts.update(ts => [...ts, { id, message, type }]);
    setTimeout(() => this.dismiss(id), duration);
  }
}
