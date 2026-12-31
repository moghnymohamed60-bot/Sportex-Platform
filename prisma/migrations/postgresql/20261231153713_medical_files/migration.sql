-- CreateTable
CREATE TABLE "medical_files" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "medical_case_id" CHAR(36) NOT NULL,
    "doctor_id" CHAR(36) NOT NULL,
    "file_key" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "size_bytes" INTEGER NOT NULL DEFAULT 0,
    "status" "DocumentStatus" NOT NULL DEFAULT 'UPLOADING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "medical_files_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "medical_files_file_key_key" ON "medical_files"("file_key");

-- CreateIndex
CREATE INDEX "medical_files_club_id_idx" ON "medical_files"("club_id");

-- CreateIndex
CREATE INDEX "medical_files_medical_case_id_idx" ON "medical_files"("medical_case_id");

-- CreateIndex
CREATE INDEX "medical_files_doctor_id_idx" ON "medical_files"("doctor_id");

-- AddForeignKey
ALTER TABLE "medical_files" ADD CONSTRAINT "medical_files_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medical_files" ADD CONSTRAINT "medical_files_medical_case_id_fkey" FOREIGN KEY ("medical_case_id") REFERENCES "medical_cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medical_files" ADD CONSTRAINT "medical_files_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

