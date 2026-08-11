import { CommonModule, DatePipe, NgFor, NgIf } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { BarberService } from '../services/barber.service';
import { AuthService } from '../services/auth.service';
import { TranslatePipe } from '../pipes/translate.pipe';

export interface ScheduleRow {
  appointmentId: string;
  time: Date;
  haircutName: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  email: string;
  isUpcoming: boolean;
}

interface DayColumn {
  date: Date;
  key: string;
  weekday: string;
  dayNum: string;
  isToday: boolean;
  appointments: ScheduleRow[];
}

@Component({
  selector: 'app-barber-schedule',
  standalone: true,
  imports: [CommonModule, NgIf, NgFor, TranslatePipe, DatePipe],
  templateUrl: './barber-schedule.component.html',
  styleUrl: './barber-schedule.component.css'
})
export class BarberScheduleComponent implements OnInit {
  isLoading = true;
  loadError = false;
  barberId: string | null = null;
  allRows: ScheduleRow[] = [];
  days: DayColumn[] = [];
  weekLabel = '';
  weekCount = 0;
  weekOffset = 0;

  selected: ScheduleRow | null = null;
  cancelling = false;
  actionError = false;

  constructor(
    private barberService: BarberService,
    private authService: AuthService
  ) {}

  ngOnInit(): void {
    this.barberId = this.authService.getBarberId();
    if (!this.barberId) {
      this.isLoading = false;
      this.loadError = true;
      return;
    }
    this.load();
  }

  load(): void {
    if (!this.barberId) {
      return;
    }
    this.isLoading = true;
    this.loadError = false;
    this.barberService.getUsedAppointmentsByBarberId(this.barberId).subscribe({
      next: (rows) => {
        const now = Date.now();
        this.allRows = (rows || []).map((row: any) => {
          const time = new Date(row.time || row.Time);
          return {
            appointmentId: String(row.appointmentId || row.AppointmentId),
            time,
            haircutName: row.haircutName || row.HaircutName || '—',
            firstName: row.firstName || row.FirstName || '',
            lastName: row.lastName || row.LastName || '',
            phoneNumber: row.phoneNumber || row.PhoneNumber || '',
            email: row.email || row.Email || '',
            isUpcoming: time.getTime() >= now
          };
        });
        this.buildWeek();
        this.isLoading = false;
      },
      error: () => {
        this.isLoading = false;
        this.loadError = true;
      }
    });
  }

  prevWeek(): void {
    this.weekOffset -= 1;
    this.buildWeek();
  }

  nextWeek(): void {
    this.weekOffset += 1;
    this.buildWeek();
  }

  goToday(): void {
    this.weekOffset = 0;
    this.buildWeek();
  }

  openAppointment(row: ScheduleRow, event: Event): void {
    event.stopPropagation();
    this.selected = row;
    this.actionError = false;
  }

  closeDetail(): void {
    this.selected = null;
    this.actionError = false;
  }

  cancelSelected(): void {
    if (!this.selected || this.cancelling) {
      return;
    }
    if (!confirm('Otkaži ovaj termin? / Cancel this appointment?')) {
      return;
    }
    this.cancelling = true;
    const id = this.selected.appointmentId;
    this.barberService.deleteAppointment(id).subscribe({
      next: () => {
        this.cancelling = false;
        this.allRows = this.allRows.filter((r) => r.appointmentId !== id);
        this.buildWeek();
        this.selected = null;
        this.actionError = false;
      },
      error: () => {
        this.cancelling = false;
        this.actionError = true;
      }
    });
  }

  private buildWeek(): void {
    const monday = this.startOfWeek(this.addDays(new Date(), this.weekOffset * 7));
    const sunday = this.addDays(monday, 6);
    const todayKey = this.dayKey(new Date());
    const locale = typeof navigator !== 'undefined' ? navigator.language : 'en';

    this.days = Array.from({ length: 7 }, (_, i) => {
      const date = this.addDays(monday, i);
      const key = this.dayKey(date);
      const appointments = this.allRows
        .filter((r) => this.dayKey(r.time) === key)
        .sort((a, b) => a.time.getTime() - b.time.getTime());
      return {
        date,
        key,
        weekday: date.toLocaleDateString(locale, { weekday: 'short' }),
        dayNum: date.toLocaleDateString(locale, { day: '2-digit', month: 'short' }),
        isToday: key === todayKey,
        appointments
      };
    });

    this.weekCount = this.days.reduce((n, d) => n + d.appointments.length, 0);
    this.weekLabel = `${monday.toLocaleDateString(locale, {
      day: '2-digit',
      month: 'short'
    })} – ${sunday.toLocaleDateString(locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })}`;
  }

  private startOfWeek(date: Date): Date {
    const d = new Date(date);
    d.setHours(12, 0, 0, 0);
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    return d;
  }

  private addDays(date: Date, days: number): Date {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return d;
  }

  private dayKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
}
