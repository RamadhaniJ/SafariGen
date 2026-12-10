// Activities box (and, with other props, the Optional meals box) on a day card of the quote builder
// (new quote: MainPage.jsx, edit: Edit/EditItinerary.jsx).
// A stay of several nights (e.g. "Day 3 – 4") gets one list per day, each with its own Add/Edit button.
// Each item keeps `day_offset`: 0 = the stay's first day, 1 = the second … (saved in Activity.day_offset
// and OptionalMeal.day_offset). The helpers below work for both.
import { Plus, Sparkles } from "lucide-react";

/** Day of the stay an activity is on, kept inside the stay when nights are reduced. */
export const activityOffset = (act, nights) =>
  Math.min(Math.max(Number(act?.day_offset) || 0, 0), Math.max(Number(nights) || 1, 1) - 1);

/** Activities of one day of the stay. */
export const activitiesOnDay = (activities, nights, offset) =>
  (activities || []).filter((a) => activityOffset(a, nights) === offset);

/** Replace the activities of one day of the stay, keeping the other days' ones. */
export const replaceDayActivities = (activities, nights, offset, updated) =>
  [
    ...(activities || []).filter((a) => activityOffset(a, nights) !== offset),
    ...(updated || []).map((a) => ({ ...a, day_offset: offset })),
  ].sort((a, b) => activityOffset(a, nights) - activityOffset(b, nights));

const chip = "px-2.5 py-1 bg-white border border-[#DDE2CC] text-[11px] font-semibold text-[#25291E]";
const btn =
  "px-2.5 py-1.5 bg-[#E5EBCF] hover:bg-[#DDE4C4] text-[#3C4330] border border-[#50583A]/25 text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A]";

const activityName = (act, idx) => act.activity_type_name || act.activity_type_title || `Activity #${idx + 1}`;

/**
 * @param activities  the stay's activities
 * @param nights      nights of the stay
 * @param firstDay    tour day number of the stay's first day (e.g. 3)
 * @param dateFor     (tourDayNumber) => "13 Feb 2027" (may return "")
 * @param onEdit      (offset) => open the activities window for that day of the stay
 * @param title, Icon, noun, nameOf  to reuse the box for optional meals
 */
export default function StayActivities({
  activities = [], nights = 1, firstDay, dateFor, onEdit,
  title = "Activities", Icon = Sparkles, noun = "activities", nameOf = activityName,
}) {
  const n = Math.max(Number(nights) || 1, 1);
  const days = Array.from({ length: n }, (_, o) => o);

  return (
    <div className="bg-[#F4F6EC]/60 border border-[#DDE2CC] p-4 space-y-3">
      <div className="flex items-center justify-between border-b border-[#DDE2CC] pb-3">
        <h4 className="text-[11px] font-bold text-[#25291E] flex items-center gap-2 uppercase tracking-widest">
          <Icon className="w-3.5 h-3.5 text-[#50583A]" />
          {n > 1 ? `${title} per day` : title} ({activities.length})
        </h4>
        {n === 1 && (
          <button type="button" onClick={() => onEdit(0)} className={btn}>
            <Plus className="w-3 h-3" />
            {activities.length > 0 ? "Edit" : "Add"}
          </button>
        )}
      </div>

      {days.map((o) => {
        const list = activitiesOnDay(activities, n, o);
        const dayNo = firstDay + o;
        const date = dateFor ? dateFor(dayNo) : "";
        return (
          <div key={o} className={n > 1 ? "space-y-2 border-b border-dashed border-[#DDE2CC] pb-3 last:border-0 last:pb-0" : ""}>
            {n > 1 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#3C4330]">
                  Day {dayNo}
                  {date && <span className="ml-1.5 font-medium normal-case tracking-normal text-[#5E6352]">· {date}</span>}
                </span>
                <button type="button" onClick={() => onEdit(o)} className={btn} aria-label={`${list.length ? "Edit" : "Add"} ${noun} for day ${dayNo}`}>
                  <Plus className="w-3 h-3" />
                  {list.length > 0 ? "Edit" : "Add"}
                </button>
              </div>
            )}
            {list.length === 0 ? (
              <p className={`text-xs text-[#5E6352] italic ${n > 1 ? "" : "py-2 text-center"}`}>
                No {noun}{n > 1 ? " for this day" : " added for this day"}.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {list.map((act, idx) => (
                  <span key={act.id || act.temp_id || idx} className={chip}>{nameOf(act, idx)}</span>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
