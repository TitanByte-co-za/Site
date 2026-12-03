CREATE INDEX signature_claims_by_request
  ON signature_claims(uid,request_id,day);
