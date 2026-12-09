import AutoRefresh from "./AutoRefresh";
import EnquiriesTable, { NewCount } from "./EnquiriesTable";

// Live DB list: always render on request, no placeholder flash on camera
export const instant = false;

export default function Enquiries() {
  return (
    <main className="wrap">
      <AutoRefresh />
      <header className="page-header">
        <div>
          <span className="eyebrow">Harbor &amp; Pine Injury Law</span>
          <h1>New enquiries</h1>
          <p className="desc">Captured by the firm&apos;s AI assistant. Every enquiry is reviewed by an attorney.</p>
        </div>
        <NewCount />
      </header>
      <EnquiriesTable />
      <p className="foot">Times shown in Denver time</p>
    </main>
  );
}
