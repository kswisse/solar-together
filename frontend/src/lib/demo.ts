// Build-time flags for the public competition demo. NEXT_PUBLIC_* values are inlined
// into the client bundle by `next build`, so they must be present at build time (Render
// passes service environment variables to Docker builds as build arguments).
export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

export const DEMO_BANNER =
  "ĐÂY LÀ PHIÊN BẢN TRÌNH DIỄN. Chỉ sử dụng dữ liệu giả lập. Không nhập số điện thoại, hóa đơn điện hoặc thông tin cá nhân thật.";

export const DEMO_FORM_NOTE =
  "Bản trình diễn công khai dùng dữ liệu giả lập. Không nhập số điện thoại, số hóa đơn điện hoặc thông tin cá nhân thật.";
