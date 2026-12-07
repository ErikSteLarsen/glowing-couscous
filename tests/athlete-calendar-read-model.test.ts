import assert from 'node:assert/strict';
import test from 'node:test';
import { createAthleteService } from '../lib/athlete-service.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

test('Calendar week and month show the same imported outcomes with or without telemetry', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const athlete = await db.user.create({ data: { name: 'Rider', email: 'calendar@example.test' } });
    const telemetryJson = JSON.stringify({
      version: 1,
      points: [
        { elapsedSec: 0, heartRateBpm: 120 },
        { elapsedSec: 60, heartRateBpm: 150 },
      ],
    });
    for (const [index, metricsSource] of ['file-import', 'strava-import'].entries()) {
      const date = new Date(2026, 11, 7 + index, 12);
      await db.session.create({
        data: {
          athleteId: athlete.id,
          title: metricsSource,
          date,
          sport: 'BIKING',
          status: 'completed',
          source: 'activity-import',
          activity: {
            create: {
              athleteId: athlete.id,
              completedAt: date,
              durationSec: 7200,
              distanceMeters: 54000,
              tss: 0,
              zoneDistributionJson: index === 0 ? '[7200,0,0,0,0]' : '{}',
              segmentsJson: JSON.stringify([
                { key: 'tempo', zone: 2, durationSec: 7200, label: 'Tempo', color: '', tint: '' },
              ]),
              metricsSource,
              telemetryJson,
            },
          },
        },
      });
    }

    const service = createAthleteService({ db, now: () => new Date(2026, 11, 8, 12) });
    async function calendarData(view: 'week' | 'month') {
      const calendar = await service.loadCalendarView(athlete.id, '2026-12-08', view);
      assert.ok(calendar);
      const { days, weeks, ...period } = calendar;
      const calendarDays = (view === 'week' ? days : weeks.flat()).map(({ sessions, ...day }) => ({
        ...day,
        // The Calendar page only passes summary fields and segments to its client.
        sessions: sessions.map(({ intensityTimeline: _intensityTimeline, ...session }) => session),
      }));
      const sessions = calendarDays.flatMap((day) => day.sessions);
      assert.deepEqual(sessions.map(({ title, tss, activityDurationSec, distanceMeters, segments }) =>
        [title, tss, activityDurationSec, distanceMeters, segments[0]?.key]), [
        ['file-import', 0, 7200, 54000, 'tempo'],
        ['strava-import', null, 7200, 54000, 'tempo'],
      ]);
      return { ...period, calendarDays };
    }

    const week = await calendarData('week');
    const month = await calendarData('month');
    await db.activity.updateMany({ where: { athleteId: athlete.id }, data: { telemetryJson: null } });
    assert.deepEqual(await calendarData('week'), week);
    assert.deepEqual(await calendarData('month'), month);
  });
});
