import { defineConfig } from "vite";

// 방 서버가 dist에서 교사·학생 화면과 혼자 놀기를 각각 연다.
export default defineConfig({
  build: {
    rollupOptions: { input: ["plaza.html", "teacher.html", "play.html", "stage.html", "cuts.html"] },
  },
});
