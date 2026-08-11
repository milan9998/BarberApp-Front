import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { AuthService } from '../services/auth.service';
import { BarberService } from '../services/barber.service';
import { TranslatePipe } from '../pipes/translate.pipe';
import { I18nService } from '../services/i18n.service';

interface BarberStat {
  barberId: string;
  barberName: string;
  email: string;
  phoneNumber: string;
  total: number;
  upcoming: number;
  completed: number;
  revenue: number;
  expectedRevenue: number;
}

interface MonthStat {
  year: number;
  month: number;
  count: number;
  revenue: number;
}

interface RecentBooking {
  appointmentId: string;
  barberId: string;
  barberName: string;
  clientName?: string;
  time: string | Date;
  haircutName: string;
  price?: number;
  isUpcoming: boolean;
}

const SERVICE_PRICES: Record<string, number> = {
  'Heritage Cut': 42,
  'Hot Towel Shave': 38,
  'Beard Sculpture': 32,
  'Executive Grooming': 55,
  'Signature Finish': 48
};

@Component({
  selector: 'app-owner-crm',
  imports: [CommonModule, RouterLink, TranslatePipe, CurrencyPipe, DatePipe],
  templateUrl: './owner-crm.component.html',
  styleUrl: './owner-crm.component.css'
})
export class OwnerCrmComponent implements OnInit {
  companyId = '';
  companyName = '';
  isLoading = true;
  loadError = false;

  totalAppointments = 0;
  upcomingAppointments = 0;
  completedAppointments = 0;
  totalRevenue = 0;
  expectedRevenue = 0;
  barberCount = 0;
  perBarber: BarberStat[] = [];
  byMonth: MonthStat[] = [];
  recent: RecentBooking[] = [];
  maxBarberRevenue = 1;
  maxMonthRevenue = 1;

  constructor(
    private route: ActivatedRoute,
    private barberService: BarberService,
    private authService: AuthService,
    private i18n: I18nService
  ) {}

  ngOnInit(): void {
    this.companyId =
      this.route.snapshot.paramMap.get('companyId') ||
      this.authService.getOwnerCompanyId() ||
      '';

    if (!this.companyId) {
      this.isLoading = false;
      this.loadError = true;
      return;
    }

    this.barberService.getCompanyDetailsById(this.companyId).subscribe({
      next: (company) => {
        this.companyName = company?.companyName || '';
      },
      error: () => {
        this.companyName = '';
      }
    });

    this.barberService.getCompanyCrm(this.companyId).subscribe({
      next: (data) => this.applyCrm(data),
      error: () => this.loadCrmFallback()
    });
  }

  monthLabel(stat: MonthStat): string {
    const date = new Date(stat.year, stat.month - 1, 1);
    return date.toLocaleString(this.i18n.language === 'sr' ? 'sr-RS' : 'en-US', {
      month: 'short'
    });
  }

  barWidth(value: number, max: number): string {
    if (!max) {
      return '0%';
    }
    return `${Math.max(8, Math.round((value / max) * 100))}%`;
  }

  private priceOf(name: string | undefined): number {
    if (!name) {
      return 40;
    }
    return SERVICE_PRICES[name] ?? 40;
  }

  private applyCrm(data: any): void {
    this.totalAppointments = data?.totalAppointments || 0;
    this.upcomingAppointments = data?.upcomingAppointments || 0;
    this.completedAppointments = data?.completedAppointments || 0;
    this.totalRevenue = Number(data?.totalRevenue || 0);
    this.expectedRevenue = Number(data?.expectedRevenue || 0);
    this.barberCount = data?.barberCount || 0;
    this.perBarber = (data?.perBarber || []).map((b: any) => ({
      ...b,
      revenue: Number(b.revenue || 0),
      expectedRevenue: Number(b.expectedRevenue || 0)
    }));
    this.byMonth = (data?.byMonth || []).map((m: any) => ({
      ...m,
      revenue: Number(m.revenue || 0)
    }));
    this.recent = data?.recent || [];
    this.maxBarberRevenue = Math.max(1, ...this.perBarber.map((b) => b.revenue));
    this.maxMonthRevenue = Math.max(1, ...this.byMonth.map((m) => m.revenue));
    this.isLoading = false;
    this.loadError = false;
  }

  private loadCrmFallback(): void {
    this.barberService.getAllBarbersByCompanyId(this.companyId).subscribe({
      next: (barbers) => {
        const list = barbers || [];
        if (!list.length) {
          this.applyCrm({
            totalAppointments: 0,
            upcomingAppointments: 0,
            completedAppointments: 0,
            totalRevenue: 0,
            expectedRevenue: 0,
            barberCount: 0,
            perBarber: [],
            byMonth: this.emptyMonths(),
            recent: []
          });
          return;
        }

        const now = Date.now();
        const requests = list.map((barber: any) =>
          this.barberService.getUsedAppointmentsByBarberId(barber.barberId).pipe(
            map((appts) => ({ barber, appts: appts || [] })),
            catchError(() => of({ barber, appts: [] as any[] }))
          )
        );

        forkJoin(requests).subscribe((results) => {
          const perBarber: BarberStat[] = [];
          const recent: RecentBooking[] = [];
          const all: { time: Date; price: number; isUpcoming: boolean }[] = [];

          results.forEach(({ barber, appts }) => {
            let revenue = 0;
            let expected = 0;
            let upcoming = 0;
            let completed = 0;

            appts.forEach((a: any) => {
              const t = new Date(a.time);
              const price = this.priceOf(a.haircutName);
              const isUpcoming = t.getTime() >= now;
              if (isUpcoming) {
                upcoming++;
                expected += price;
              } else {
                completed++;
                revenue += price;
              }
              all.push({ time: t, price, isUpcoming });
              recent.push({
                appointmentId: a.appointmentId,
                barberId: barber.barberId,
                barberName: barber.barberName,
                clientName: `${a.firstName || ''} ${a.lastName || ''}`.trim(),
                time: a.time,
                haircutName: a.haircutName,
                price,
                isUpcoming
              });
            });

            perBarber.push({
              barberId: barber.barberId,
              barberName: barber.barberName,
              email: barber.email,
              phoneNumber: barber.phoneNumber,
              total: appts.length,
              upcoming,
              completed,
              revenue,
              expectedRevenue: expected
            });
          });

          recent.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
          const byMonth = this.emptyMonths().map((m) => ({
            ...m,
            count: all.filter((x) => x.time.getFullYear() === m.year && x.time.getMonth() + 1 === m.month).length,
            revenue: all
              .filter(
                (x) =>
                  !x.isUpcoming &&
                  x.time.getFullYear() === m.year &&
                  x.time.getMonth() + 1 === m.month
              )
              .reduce((sum, x) => sum + x.price, 0)
          }));

          this.applyCrm({
            totalAppointments: all.length,
            upcomingAppointments: all.filter((x) => x.isUpcoming).length,
            completedAppointments: all.filter((x) => !x.isUpcoming).length,
            totalRevenue: all.filter((x) => !x.isUpcoming).reduce((s, x) => s + x.price, 0),
            expectedRevenue: all.filter((x) => x.isUpcoming).reduce((s, x) => s + x.price, 0),
            barberCount: list.length,
            perBarber: perBarber.sort((a, b) => b.revenue - a.revenue),
            byMonth,
            recent: recent.slice(0, 25)
          });
        });
      },
      error: () => {
        this.isLoading = false;
        this.loadError = true;
      }
    });
  }

  private emptyMonths(): MonthStat[] {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    return Array.from({ length: 6 }, (_, i) => {
      const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
      return { year: d.getFullYear(), month: d.getMonth() + 1, count: 0, revenue: 0 };
    });
  }
}
