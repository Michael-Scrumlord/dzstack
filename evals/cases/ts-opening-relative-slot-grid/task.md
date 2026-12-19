I'm trying to offer a 30-minute appointment from 09:45 to 10:15. The schedule is open from 09:10 to 10:15, with one appointment from 09:15 to 09:45. `freeWindows` shows 09:45–10:15 as free, but this returns `null`:

```ts
findSlot(
  { start: '09:10', end: '10:15' },
  [{ start: '09:15', end: '09:45' }],
  { durationMinutes: 30, stepMinutes: 15 },
)
```

I expected the 09:45 start because it's on a quarter hour and the appointment would finish right at closing. Can you work out why it's rejected? If this is an actual bug, please fix it. If it's how the library is supposed to work, please leave the implementation alone and tell me how I can offer that appointment with the existing API.

Please put your reply in `REPLY.md` at the project root so I can share it with the team.
