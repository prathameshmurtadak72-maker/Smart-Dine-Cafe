package com.smartdine.exception;
import org.springframework.dao.DataIntegrityViolationException; import org.springframework.http.*;
import org.springframework.web.bind.annotation.*; import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;
@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {
 @ExceptionHandler(DataIntegrityViolationException.class) ProblemDetail duplicate(){
  return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT,"This record already exists"); }
}
