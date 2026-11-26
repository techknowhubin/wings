import { useParams } from "react-router-dom";
import PackageFormEditor from "./components/PackageFormEditor";

export default function EditPackage() {
  const { id } = useParams();
  return <PackageFormEditor packageId={id} />;
}
