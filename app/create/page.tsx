import ModeStart from "../../components/ModeStart";

export default function CreatePage() {
  return (
    <ModeStart mode="create" title="Make your own version"
      text="Add a video you like, then your photos and clips."
      points={["Get a clear list of what to upload", "Preview before you download", "Supported effects only, so it may not be an exact copy", "Sign in only to save or download"]} />
  );
}
