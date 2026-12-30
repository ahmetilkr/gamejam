# API belgesi

Bu dosyayı `npm run docs` üretir; elle değiştirme.

Uygulamanın dışarıya açık, sürümlü bir REST API'si yoktur; tek istemcisi kendi arayüzüdür. İki tür uç vardır: dosya veren HTTP adresleri ve Next.js sunucu işlemleri (Server Action). İkisinde de kimlik, tarayıcıdaki `__Host-session` çereziyle belirlenir (yerel geliştirmede `session`).

## HTTP adresleri

| Yöntem | Adres | Ne yapar | Kim |
|---|---|---|---|
| POST | `/api/dosyalar?amac=&etkinlik=&ad=` | Dosya yükler; gövde ham dosyadır. `201 { token, name, sizeBytes }` | Amaca göre rol; transkript girişsiz, yalnızca başvuru süresinde |
| GET | `/api/dosyalar/{id}?g=320\|640\|1280` | Dosyayı veya küçültülmüş görseli verir; video için `Range` destekler | Dosyanın bağlı olduğu kayda göre |
| GET | `/api/belgeler/{id}` | Belgenin PDF'i | Belge sahibi veya organizatör |
| GET | `/etkinlik/{slug}/takvim.ics` | Etkinlik takvimi | Yayındaki etkinlik için herkes |
| GET | `/etkinlikler/{id}/basvurular/disa-aktar` | Başvurular, CSV | Organizatör |
| GET | `/etkinlikler/{id}/devam/disa-aktar` | Devam özeti, CSV | Organizatör |
| GET | `/etkinlikler/{id}/hakedis/disa-aktar` | Hakediş, CSV | Organizatör; eğitmen yalnızca kendisininki |
| GET | `/etkinlikler/{id}/butce/disa-aktar` | Maliyet raporu, CSV | Organizatör |
| GET | `/etkinlikler/{id}/raporlar/disa-aktar?tur=csv\|xlsx\|pdf&rapor=` | Yönetim raporları | Organizatör |
| GET | `/karsilastirma/disa-aktar?tur=csv\|xlsx\|pdf` | Etkinlik karşılaştırması | Organizatör; yalnızca yönettiği etkinlikler |
| GET | `/etkinlikler/{id}/sertifikalar/onizleme?tur=` | Örnek belge, PDF | Organizatör |
| GET | `http://127.0.0.1:3001/{dosya}/{süre.imza}/{yol}` | HTML5 oyun dosyası (ayrı sunucu) | 6 saat geçerli imzalı adres |

| Yanıt | Anlamı |
|---|---|
| 400 | Eksik veya geçersiz alan |
| 403 | Yükleme yetkisi yok |
| 404 | Kayıt yok veya görme yetkisi yok; ikisi ayırt edilmez |
| 413 | Boyut veya depolama sınırı aşıldı |
| 422 | Dosya içeriği reddedildi |
| 429 | İstek sınırı aşıldı; `Retry-After` başlığı saniye verir |
| 500 | Beklenmeyen hata; ayrıntı yalnızca sunucu kaydında |

## Sunucu işlemleri

Hepsi aynı kaynaktan gelen `POST` isteğidir ve `src/server/action.ts` içinden geçer: kaynak denetimi, oturum, zod ile alan doğrulama, modülde yetki, güvenli hata iletisi. Sonuç `{ status, message, fieldErrors, values }` biçimindedir; şifre ve belirteç alanları geri dönmez.

### `(hesap)/actions.ts`

- `loginAction` (giriş gerekmez)
- `verifyCodeAction` (giriş gerekmez)
- `logoutAction` (giriş gerekmez)
- `forgotPasswordAction` (giriş gerekmez)
- `setPasswordAction` (giriş gerekmez)
- `signUpAction` (giriş gerekmez)

### `(uygulama)/actions.ts`

- `updateProfileAction`
- `changePasswordAction`
- `revokeSessionAction`
- `revokeSessionsAction`
- `startTwoFactorAction`
- `confirmTwoFactorAction`
- `renewRecoveryCodesAction`
- `disableTwoFactorAction`
- `resetTwoFactorAction`
- `setTwoFactorPolicyAction`
- `createUserAction`
- `resendActivationAction`
- `setUserStatusAction`
- `grantRoleAction`
- `revokeRoleAction`
- `respondToInvitationAction`
- `openNotificationAction`
- `markNotificationReadAction`
- `readAllNotificationsAction`

### `(uygulama)/etkinlikler/[eventId]/application-actions.ts`

- `saveFormFieldsAction`
- `saveSelectionCriteriaAction`
- `saveReviewAction`
- `setStudentVerifiedAction`
- `requestGithubAction`
- `buildListAction`
- `announceSelectionAction`
- `decideManuallyAction`
- `retryEmailsAction`
- `saveTemplateAction`
- `resetTemplateAction`

### `(uygulama)/etkinlikler/[eventId]/camp-actions.ts`

- `saveTrainingAction`
- `deleteTrainingAction`
- `saveSessionAction`
- `cancelSessionAction`
- `addMaterialAction`
- `removeMaterialAction`
- `askQuestionAction`
- `answerQuestionAction`
- `saveFeedbackAction`
- `saveAttendanceAction`
- `savePayRateAction`
- `reportMinutesAction`
- `approveMinutesAction`
- `approveEarningAction`
- `payEarningAction`
- `adjustEarningAction`

### `(uygulama)/etkinlikler/[eventId]/competition-actions.ts`

- `saveInputTypesAction`
- `saveOwnInputsAction`
- `previewTeamsAction`
- `applyTeamsAction`
- `dissolveTeamsAction`
- `createTeamAction`
- `moveMemberAction`
- `withdrawAction`
- `updateTeamAction`
- `saveTaskAction`
- `deleteTaskAction`
- `addDevlogAction`
- `openSupportAction`
- `replySupportAction`
- `resolveSupportAction`
- `saveTopicAction`
- `extendDeadlineAction`
- `saveGameAction`
- `addScreenshotAction`
- `removeScreenshotAction`
- `submitVersionAction`
- `chooseVersionAction`
- `publishGameAction`
- `saveJuryCriteriaAction`
- `saveEvaluationAction`
- `reopenEvaluationAction`
- `setJuryDueAction`
- `setVoteWindowAction`
- `calculateResultsAction`
- `clearResultsAction`
- `scheduleResultsAction`
- `saveAwardsAction`

### `(uygulama)/etkinlikler/[eventId]/configuration-actions.ts`

- `createEventAction`
- `updateDetailsAction`
- `setEventStatusAction`
- `updatePhasesAction`
- `updateSettingsAction`
- `updateThemeAction`
- `saveFaqAction`
- `deleteFaqAction`

### `(uygulama)/etkinlikler/[eventId]/oturumlar/[sessionId]/qr/actions.ts`

- `createQrAction`

### `(uygulama)/etkinlikler/[eventId]/support-actions.ts`

- `saveAnnouncementAction`
- `deleteAnnouncementAction`
- `createPostAction`
- `toggleLikeAction`
- `addCommentAction`
- `hideCommentAction`
- `reportPostAction`
- `moderatePostAction`
- `deletePostAction`
- `saveAlbumAction`
- `saveCertificateTemplateAction`
- `issueCertificatesAction`
- `revokeCertificateAction`
- `replaceCertificateAction`
- `saveSponsorAction`
- `deleteSponsorAction`
- `addSupportAction`
- `deleteSupportAction`
- `saveBudgetEntryAction`
- `deleteBudgetEntryAction`
- `saveMealAction`
- `deleteMealAction`
- `saveEquipmentAction`
- `saveWorkspaceAction`
- `deleteResourceAction`
- `allocateAction`
- `removeAllocationAction`
- `saveOrganizerTaskAction`
- `deleteOrganizerTaskAction`

### `(uygulama)/yoklama/actions.ts`

- `checkInAction`

### `(uygulama)/yonetim/bolumler/actions.ts`

- `addDepartmentAction`
- `removeDepartmentAction`

### `basvurum/actions.ts`

- `submitApplicationAction` (giriş gerekmez)
- `openLinkAction` (giriş gerekmez)
- `requestLinkAction` (giriş gerekmez)
- `updateApplicationAction` (giriş gerekmez)
- `withdrawApplicationAction` (giriş gerekmez)
- `closeApplicationAction` (giriş gerekmez)

### `oyun/actions.ts`

- `voteAction` (giriş gerekmez)
