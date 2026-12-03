import Legal from "../../components/Legal";

export default function TermsPage() {
  return (
    <Legal title="Terms of use" sections={[
      ["Your content", "Upload only videos, photos and music you have the right to use."],
      ["Reference videos", "References are for learning an editing style. Do not copy another creator's footage or music."],
      ["Results", "ReClip aims for a close recreation and cannot promise an exact copy."],
      ["Acceptable use", "No unlawful, abusive or harmful content."],
      ["Business details", "To be added: company name, location, governing law and contact."],
    ]} />
  );
}
