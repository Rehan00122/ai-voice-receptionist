import AutoRefresh from "../AutoRefresh";
import EnquiriesTable, { NewCount } from "../EnquiriesTable";
import CallPanel from "./CallPanel";

export const instant = false;
export const metadata = { title: "After-hours call · Harbor & Pine" };

// Recording view: the call on the left, the firm's live enquiries list on the right.
export default function CallDemo() {
  return (
    <main className="wrap">
      <AutoRefresh />
      <header className="page-header">
        <div>
          <span className="eyebrow">Harbor &amp; Pine Injury Law</span>
          <h1>After-hours calls</h1>
          <p className="desc">The AI assistant answers, books the consultation and hands the enquiry to an attorney.</p>
        </div>
        <NewCount />
      </header>
      <div className="split">
        <CallPanel />
        <EnquiriesTable compact />
      </div>
    </main>
  );
}
