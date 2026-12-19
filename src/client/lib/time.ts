const manila = new Intl.DateTimeFormat('en-PH', {
  timeZone: 'Asia/Manila',
  dateStyle: 'medium',
  timeStyle: 'short',
})

/** A SQLite UTC timestamp (`YYYY-MM-DD HH:MM:SS`) shown in Manila time. */
export function manilaTime(utc: string) {
  return manila.format(new Date(utc.replace(' ', 'T') + 'Z'))
}
