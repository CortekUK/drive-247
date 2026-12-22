import { Suspense } from "react";
import { BookACall } from "./book-a-call";

export default function BookACallPage() {
  return (
    <Suspense fallback={null}>
      <BookACall />
    </Suspense>
  );
}
