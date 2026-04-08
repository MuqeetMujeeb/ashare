output "vpc_id" {
  description = "VPC ID"
  value       = module.vpc.vpc_id
}

output "rds_endpoint" {
  description = "RDS endpoint"
  value       = aws_db_instance.main.endpoint
}

output "redis_endpoint" {
  description = "Redis primary endpoint"
  value       = aws_elasticache_replication_group.main.primary_endpoint_address
}

output "eks_cluster_name" {
  description = "EKS cluster name"
  value       = module.eks.cluster_name
}

output "eks_cluster_endpoint" {
  description = "EKS cluster endpoint"
  value       = module.eks.cluster_endpoint
}

output "s3_raw_bucket" {
  description = "Raw media S3 bucket"
  value       = aws_s3_bucket.raw.id
}

output "s3_proxy_bucket" {
  description = "Proxy media S3 bucket"
  value       = aws_s3_bucket.proxy.id
}

output "s3_thumbs_bucket" {
  description = "Thumbnails S3 bucket"
  value       = aws_s3_bucket.thumbs.id
}

output "ecr_backend_url" {
  description = "Backend ECR repository URL"
  value       = aws_ecr_repository.backend.repository_url
}
