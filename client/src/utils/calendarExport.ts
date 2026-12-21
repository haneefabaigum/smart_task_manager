import { ScheduleBlock } from '../services/api';

const toGCalDateTime = (dateStr: string, timeStr: string) => {
  const cleanDate = dateStr.replace(/-/g, '');
  const cleanTime = timeStr.replace(/:/g, '') + '00';
  return `${cleanDate}T${cleanTime}`;
};

export function buildGoogleCalendarUrl({
  title,
  description = '',
  date,
  startTime,
  endTime
}: {
  title: string;
  description?: string;
  date: string;
  startTime: string;
  endTime: string;
}) {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    details: description || 'Scheduled via WorkSphere AI',
    dates: `${toGCalDateTime(date, startTime)}/${toGCalDateTime(date, endTime)}`
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function downloadScheduleIcs(scheduleDate: string, blocks: ScheduleBlock[]) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//WorkSphere AI//Smart Scheduler//EN'
  ];

  blocks
    .filter((b) => b.type === 'task')
    .forEach((b, idx) => {
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:worksphere-${scheduleDate}-${idx}@worksphere.ai`);
      lines.push(`DTSTART:${toGCalDateTime(scheduleDate, b.startTime)}`);
      lines.push(`DTEND:${toGCalDateTime(scheduleDate, b.endTime)}`);
      lines.push(`SUMMARY:${b.title.replace(/[\r\n,;]/g, ' ')}`);
      lines.push(`DESCRIPTION:${(b.reason || 'WorkSphere AI Focus Block').replace(/[\r\n,;]/g, ' ')}`);
      lines.push('END:VEVENT');
    });

  lines.push('END:VCALENDAR');

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `worksphere-schedule-${scheduleDate}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
