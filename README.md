<div align="center">

# 🌸 smon's 2nd sem sched 🌸

**かわいい schedule planner · UPLB AY 2026–2027 · term 1262**

[![Open the schedule](https://img.shields.io/badge/%E2%96%B6_OPEN_THE_SCHEDULE-7C5A9F?style=for-the-badge&logo=github&logoColor=white)](https://persimon-c.github.io/smon-2s-sched/)
[![Build your own](https://img.shields.io/badge/%E2%9C%8E_BUILD_YOUR_OWN-B99AD9?style=for-the-badge&logo=github&logoColor=white)](https://persimon-c.github.io/smon-2s-sched/build.html)

</div>

> 🌷 this isn't my actual schedule! it's a little playground for viewing possible combinations under some custom constraints.
>
> 🎀 mostly for personal use :3, so it only includes the courses i'm planning to take. you can import ur own AMIS json, butttt may or may not work :3

---

### ✨ できること · what it does

- 👀 **view**: weekly timetable with unit + hour stats
- 🛠️ **build**: drag courses and generate conflict-free schedules
- 🔗 **share**: link it, download a PNG, or export an .ics for your calendar

### data notes

- **Capacity is advisory.** The current AMIS export reports `active = 0` for every section, so the builder shows `capacity n/a` and cannot filter full sections until a fresh export has real counts.
- **Consent sections are opt-in.** Sections with consent `D` or `I` are hidden unless you enable “Allow consent-required sections.” For CMSC 191, those sections are currently the only ones offered.
- **Faculty data is partial.** Only SAS 1 currently carries professor names. Per-course prefer/exclude rules use normalized `LAST, FIRST` matching; missing faculty is treated as “no signal,” not a penalty.
- **Meetings are validated.** Multi-block meetings are checked individually, and exact duplicate blocks are removed with a warning during import.
- **Diversity is capped, not forced.** By default the results list shows at most 3 variants per lecture combination. Uncheck “Diverse results” to see every generated variant.

<p align="center"><sub>made with 💜 · さくら · がんばって! 🌸</sub></p>
