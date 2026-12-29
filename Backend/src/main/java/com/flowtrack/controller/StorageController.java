package com.flowtrack.controller;

import com.flowtrack.dto.PresignedUploadRequest;
import com.flowtrack.dto.PresignedUploadResponse;
import com.flowtrack.service.S3StorageService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/storage")
public class StorageController {

    @Autowired
    private S3StorageService s3StorageService;

    @PostMapping(value = "/upload", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> uploadFile(
            @RequestParam("file") org.springframework.web.multipart.MultipartFile file,
            @RequestParam(value = "folder", defaultValue = "attachments") String folder) {
        if (file.isEmpty()) {
            return ResponseEntity.badRequest().build();
        }

        try {
            PresignedUploadResponse response = s3StorageService.uploadFile(file, folder);
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            try {
                String safeName = (file.getOriginalFilename() != null ? file.getOriginalFilename() : "file")
                        .replaceAll("[^a-zA-Z0-9._-]", "_");
                String key = folder + "/" + java.util.UUID.randomUUID() + "_" + safeName;
                java.nio.file.Path uploadPath = java.nio.file.Paths.get("uploads", key);
                java.nio.file.Files.createDirectories(uploadPath.getParent());
                java.nio.file.Files.copy(file.getInputStream(), uploadPath, java.nio.file.StandardCopyOption.REPLACE_EXISTING);
                String localUrl = "/api/storage/local?key=" + java.net.URLEncoder.encode(key, java.nio.charset.StandardCharsets.UTF_8);
                return ResponseEntity.ok(Map.of(
                        "fileUrl", localUrl,
                        "fileKey", key,
                        "filename", file.getOriginalFilename() != null ? file.getOriginalFilename() : safeName
                ));
            } catch (Exception localEx) {
                localEx.printStackTrace();
                return ResponseEntity.status(org.springframework.http.HttpStatus.INTERNAL_SERVER_ERROR)
                        .body(Map.of("message", localEx.getMessage() != null ? localEx.getMessage() : "Upload failed"));
            }
        }
    }

    @GetMapping("/local")
    public ResponseEntity<org.springframework.core.io.Resource> serveLocalFile(@RequestParam("key") String key) {
        try {
            java.nio.file.Path filePath = java.nio.file.Paths.get("uploads").resolve(key).normalize();
            org.springframework.core.io.Resource resource = new org.springframework.core.io.UrlResource(filePath.toUri());
            if (!resource.exists() || !resource.isReadable()) {
                return ResponseEntity.notFound().build();
            }
            String contentType = java.nio.file.Files.probeContentType(filePath);
            if (contentType == null) {
                contentType = "application/octet-stream";
            }
            return ResponseEntity.ok()
                    .contentType(org.springframework.http.MediaType.parseMediaType(contentType))
                    .header(org.springframework.http.HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + resource.getFilename() + "\"")
                    .body(resource);
        } catch (Exception e) {
            return ResponseEntity.notFound().build();
        }
    }

    @PostMapping("/presigned-upload-url")
    public ResponseEntity<PresignedUploadResponse> getPresignedUploadUrl(@RequestBody PresignedUploadRequest request) {
        if (request.getFilename() == null || request.getFilename().trim().isEmpty()) {
            return ResponseEntity.badRequest().build();
        }

        PresignedUploadResponse response = s3StorageService.generatePresignedUploadUrl(request);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/view")
    public ResponseEntity<?> viewFile(@RequestParam(value = "key", required = false) String key,
                                      @RequestParam(value = "url", required = false) String url,
                                      @RequestParam(value = "path", required = false) String path,
                                      @RequestParam(value = "localPath", required = false) String localPath) {
        String rawTarget = (localPath != null && !localPath.isBlank()) ? localPath :
                           (path != null && !path.isBlank()) ? path :
                           (key != null && !key.isBlank()) ? key : url;
        if (rawTarget == null || rawTarget.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "key, url, or path parameter is required"));
        }

        java.nio.file.Path localCheck = java.nio.file.Paths.get("uploads").resolve(rawTarget).normalize();
        if (java.nio.file.Files.exists(localCheck)) {
            return serveLocalFile(rawTarget);
        }

        try {
            String presignedUrl = s3StorageService.generatePresignedDownloadUrl(rawTarget, java.time.Duration.ofMinutes(15));
            return ResponseEntity.status(org.springframework.http.HttpStatus.FOUND)
                    .location(java.net.URI.create(presignedUrl))
                    .build();
        } catch (Exception e) {
            return serveLocalFile(rawTarget);
        }
    }

    @GetMapping("/download")
    public ResponseEntity<?> downloadFile(@RequestParam(value = "key", required = false) String key,
                                          @RequestParam(value = "url", required = false) String url,
                                          @RequestParam(value = "path", required = false) String path,
                                          @RequestParam(value = "localPath", required = false) String localPath,
                                          @RequestParam(value = "filename", required = false) String filename) {
        String rawTarget = (localPath != null && !localPath.isBlank()) ? localPath :
                           (path != null && !path.isBlank()) ? path :
                           (key != null && !key.isBlank()) ? key : url;
        if (rawTarget == null || rawTarget.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "key, url, or path parameter is required"));
        }

        try {
            String presignedUrl = s3StorageService.generatePresignedDownloadUrlWithFilename(rawTarget, filename, java.time.Duration.ofMinutes(15));
            return ResponseEntity.status(org.springframework.http.HttpStatus.FOUND)
                    .location(java.net.URI.create(presignedUrl))
                    .build();
        } catch (Exception e) {
            return ResponseEntity.status(org.springframework.http.HttpStatus.NOT_FOUND)
                    .body(Map.of("message", "Failed to retrieve file from storage: " + e.getMessage()));
        }
    }

    @GetMapping("/presigned-view-url")
    public ResponseEntity<?> getPresignedViewUrl(@RequestParam(value = "key", required = false) String key,
                                                 @RequestParam(value = "url", required = false) String url) {
        String target = (key != null && !key.isBlank()) ? key : url;
        if (target == null || target.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "key or url parameter is required"));
        }

        try {
            String presignedUrl = s3StorageService.generatePresignedDownloadUrl(target, java.time.Duration.ofMinutes(60));
            return ResponseEntity.ok(Map.of("url", presignedUrl));
        } catch (Exception e) {
            return ResponseEntity.status(org.springframework.http.HttpStatus.NOT_FOUND)
                    .body(Map.of("message", "Failed to generate presigned view URL: " + e.getMessage()));
        }
    }

    @DeleteMapping("/file")
    public ResponseEntity<?> deleteFile(@RequestParam(value = "key", required = false) String key,
                                        @RequestParam(value = "url", required = false) String url) {
        String target = (key != null && !key.isBlank()) ? key : url;
        if (target == null || target.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "key or url is required"));
        }

        s3StorageService.deleteFile(target);
        return ResponseEntity.ok(Map.of("message", "File deletion request processed"));
    }
}
