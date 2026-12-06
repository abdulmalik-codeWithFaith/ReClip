import Legal from "../../components/Legal";

export default function PrivacyPage() {
  return (
    <Legal title="Privacy" sections={[
      ["What we collect", "Your account email, project details, and the videos, photos and audio you choose to upload."],
      ["Why we use it", "To analyse reference videos, create your videos and keep your project history."],
      ["Services we plan to use", "Firebase for sign-in and data, Cloudinary for saved videos and the Gemini API for analysis."],
      ["How long we keep it", "To be decided: set the retention period for guest files and saved projects."],
      ["Contact", "To be added: how people can ask about or delete their data."],
    ]} />
  );
}
