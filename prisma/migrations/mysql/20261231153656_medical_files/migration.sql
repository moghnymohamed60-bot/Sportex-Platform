-- CreateTable
CREATE TABLE `medical_files` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `medical_case_id` CHAR(36) NOT NULL,
    `doctor_id` CHAR(36) NOT NULL,
    `file_key` VARCHAR(191) NOT NULL,
    `file_name` VARCHAR(191) NOT NULL,
    `mime_type` VARCHAR(100) NOT NULL,
    `size_bytes` INTEGER NOT NULL DEFAULT 0,
    `status` ENUM('UPLOADING', 'SCANNING', 'READY', 'INFECTED') NOT NULL DEFAULT 'UPLOADING',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `medical_files_file_key_key`(`file_key`),
    INDEX `medical_files_club_id_idx`(`club_id`),
    INDEX `medical_files_medical_case_id_idx`(`medical_case_id`),
    INDEX `medical_files_doctor_id_idx`(`doctor_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `medical_files` ADD CONSTRAINT `medical_files_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `medical_files` ADD CONSTRAINT `medical_files_medical_case_id_fkey` FOREIGN KEY (`medical_case_id`) REFERENCES `medical_cases`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `medical_files` ADD CONSTRAINT `medical_files_doctor_id_fkey` FOREIGN KEY (`doctor_id`) REFERENCES `staff`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

